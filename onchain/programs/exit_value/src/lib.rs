//! Exit Value on Solana.
//!
//! 1. Exit oracle: per-token accounts holding what a sale would actually fetch (a slippage curve built
//!    from live Jupiter quotes and CoinGecko onchain data), so lending and perps programs can value
//!    long-tail collateral at its exit price instead of its last trade price.
//! 2. Drain markets: YES/NO pools on whether a liquidity pool loses a set share of its liquidity
//!    before a deadline, resolved from CoinGecko pool data by the oracle authority.

use anchor_lang::prelude::*;
use anchor_lang::system_program;

declare_id!("4VVbgPDsGKLfTuDCjfLnrphNmq2XUPy2jPZZ85NnVNxZ");

/// Sale sizes (USD) the slippage curve is sampled at.
pub const CURVE_SIZES_USD: [u64; 6] = [100, 1_000, 10_000, 50_000, 250_000, 1_000_000];
/// `loss_bps` value meaning "no route at this size".
pub const NO_ROUTE: u16 = u16::MAX;

pub const SIDE_YES: u8 = 1; // pool drains
pub const SIDE_NO: u8 = 2; // pool holds

#[program]
pub mod exit_value {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        let c = &mut ctx.accounts.config;
        c.authority = ctx.accounts.authority.key();
        c.market_count = 0;
        c.bump = ctx.bumps.config;
        Ok(())
    }

    /// Write (or refresh) a token's exit price. Oracle authority only.
    pub fn publish_exit_price(ctx: Context<PublishExitPrice>, mint: Pubkey, args: ExitPriceArgs) -> Result<()> {
        require!(args.grade >= b'A' && args.grade <= b'F', ExitError::BadArgs);
        let clock = Clock::get()?;
        let e = &mut ctx.accounts.exit_price;
        e.mint = mint;
        e.price_e12 = args.price_e12;
        e.loss_bps = args.loss_bps;
        e.safe_chunk_usd = args.safe_chunk_usd;
        e.liquidity_usd = args.liquidity_usd;
        e.score = args.score;
        e.grade = args.grade;
        e.flags = args.flags;
        e.updated_at = clock.unix_timestamp;
        e.slot = clock.slot;
        e.bump = ctx.bumps.exit_price;
        emit!(ExitPricePublished { mint, price_e12: args.price_e12, safe_chunk_usd: args.safe_chunk_usd, score: args.score });
        Ok(())
    }

    /// Open a drain market on a pool. The authority attests the starting liquidity from CoinGecko.
    pub fn create_market(
        ctx: Context<CreateMarket>,
        pool: Pubkey,
        token_mint: Pubkey,
        threshold_bps: u16,
        start_liquidity_usd: u64,
        duration_secs: i64,
    ) -> Result<()> {
        require!(threshold_bps > 0 && threshold_bps < 10_000, ExitError::BadArgs);
        require!(duration_secs >= 60 && duration_secs <= 7 * 86_400, ExitError::BadArgs);
        require!(start_liquidity_usd > 0, ExitError::BadArgs);
        let now = Clock::get()?.unix_timestamp;
        let config = &mut ctx.accounts.config;
        let m = &mut ctx.accounts.market;
        m.id = config.market_count;
        m.pool = pool;
        m.token_mint = token_mint;
        m.threshold_bps = threshold_bps;
        m.start_liquidity_usd = start_liquidity_usd;
        m.end_liquidity_usd = 0;
        m.start_ts = now;
        m.end_ts = now + duration_secs;
        m.yes_total = 0;
        m.no_total = 0;
        m.outcome = 0;
        m.bump = ctx.bumps.market;
        config.market_count += 1;
        emit!(MarketCreated { id: m.id, pool, threshold_bps, start_liquidity_usd, end_ts: m.end_ts });
        Ok(())
    }

    /// Stake SOL on YES (drains) or NO (holds) while the market is open.
    pub fn bet(ctx: Context<Bet>, side: u8, lamports: u64) -> Result<()> {
        require!(side == SIDE_YES || side == SIDE_NO, ExitError::BadArgs);
        require!(lamports >= 1_000_000, ExitError::BetTooSmall); // 0.001 SOL
        let m = &mut ctx.accounts.market;
        require!(m.outcome == 0, ExitError::MarketClosed);
        require!(Clock::get()?.unix_timestamp < m.end_ts, ExitError::MarketClosed);

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer { from: ctx.accounts.user.to_account_info(), to: m.to_account_info() },
            ),
            lamports,
        )?;

        let p = &mut ctx.accounts.position;
        if p.user == Pubkey::default() {
            p.market = m.key();
            p.user = ctx.accounts.user.key();
            p.bump = ctx.bumps.position;
        }
        if side == SIDE_YES {
            p.yes = p.yes.checked_add(lamports).ok_or(ExitError::Overflow)?;
            m.yes_total = m.yes_total.checked_add(lamports).ok_or(ExitError::Overflow)?;
        } else {
            p.no = p.no.checked_add(lamports).ok_or(ExitError::Overflow)?;
            m.no_total = m.no_total.checked_add(lamports).ok_or(ExitError::Overflow)?;
        }
        Ok(())
    }

    /// Settle with the pool's current liquidity from CoinGecko. Authority only.
    /// YES can settle as soon as the pool has drained; NO only after the deadline.
    pub fn resolve(ctx: Context<Resolve>, end_liquidity_usd: u64) -> Result<()> {
        let m = &mut ctx.accounts.market;
        require!(m.outcome == 0, ExitError::MarketClosed);
        let drained = m.is_drained(end_liquidity_usd);
        let now = Clock::get()?.unix_timestamp;
        require!(drained || now >= m.end_ts, ExitError::TooEarly);
        m.end_liquidity_usd = end_liquidity_usd;
        m.outcome = if drained { SIDE_YES } else { SIDE_NO };
        emit!(MarketResolved { id: m.id, outcome: m.outcome, end_liquidity_usd });
        Ok(())
    }

    /// Pay out a settled position. If nobody backed the winning side, everyone gets their stake back.
    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        let m = &ctx.accounts.market;
        require!(m.outcome != 0, ExitError::NotResolved);
        let p = &mut ctx.accounts.position;
        require!(!p.claimed, ExitError::AlreadyClaimed);

        let winning_total = if m.outcome == SIDE_YES { m.yes_total } else { m.no_total };
        let mine = if m.outcome == SIDE_YES { p.yes } else { p.no };
        let payout: u64 = if winning_total == 0 {
            p.yes + p.no
        } else {
            ((mine as u128) * ((m.yes_total + m.no_total) as u128) / (winning_total as u128)) as u64
        };
        p.claimed = true;
        if payout > 0 {
            ctx.accounts.market.sub_lamports(payout)?;
            ctx.accounts.user.add_lamports(payout)?;
        }
        Ok(())
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct ExitPriceArgs {
    pub price_e12: u64,
    pub loss_bps: [u16; 6],
    pub safe_chunk_usd: u64,
    pub liquidity_usd: u64,
    pub score: u8,
    pub grade: u8,
    pub flags: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub authority: Pubkey,
    pub market_count: u64,
    pub bump: u8,
}

/// Flags in `ExitPrice::flags`.
pub mod flags {
    pub const FREEZE_AUTHORITY: u8 = 1 << 0;
    pub const MINT_AUTHORITY: u8 = 1 << 1;
    pub const PERMANENT_DELEGATE: u8 = 1 << 2;
    pub const TRANSFER_FEE: u8 = 1 << 3;
    pub const HONEYPOT: u8 = 1 << 4;
}

#[account]
#[derive(InitSpace)]
pub struct ExitPrice {
    pub mint: Pubkey,
    /// Mark price in USD × 1e12.
    pub price_e12: u64,
    /// Loss vs. mark when selling CURVE_SIZES_USD[i] into USDC, in bps. NO_ROUTE if unroutable.
    pub loss_bps: [u16; 6],
    /// Largest sale (USD) that loses at most 2%.
    pub safe_chunk_usd: u64,
    pub liquidity_usd: u64,
    pub score: u8,
    pub grade: u8,
    pub flags: u8,
    pub updated_at: i64,
    pub slot: u64,
    pub bump: u8,
}

impl ExitPrice {
    /// Loss (bps) when selling `size_usd`, linearly interpolated along the curve.
    /// Returns NO_ROUTE past the last routable point.
    pub fn loss_bps_at(&self, size_usd: u64) -> u16 {
        let mut prev = (0u64, 0u16);
        for (i, &s) in CURVE_SIZES_USD.iter().enumerate() {
            let l = self.loss_bps[i];
            if l == NO_ROUTE {
                return NO_ROUTE;
            }
            if size_usd <= s {
                let span = (s - prev.0).max(1) as u128;
                let t = (size_usd - prev.0) as u128;
                let lo = prev.1 as u128;
                let hi = l as u128;
                return (lo + (hi.saturating_sub(lo)) * t / span) as u16;
            }
            prev = (s, l);
        }
        prev.1
    }

    /// Exit-adjusted price (USD × 1e12) for a position worth `size_usd` at mark. Use this, not the mark,
    /// to value long-tail collateral. Zero means there's no route for a sale that size.
    pub fn exit_price_e12(&self, size_usd: u64) -> u64 {
        let l = self.loss_bps_at(size_usd);
        if l == NO_ROUTE || l >= 10_000 {
            return 0;
        }
        ((self.price_e12 as u128) * (10_000 - l as u128) / 10_000) as u64
    }

    pub fn is_stale(&self, now: i64, max_age_secs: i64) -> bool {
        now - self.updated_at > max_age_secs
    }
}

#[account]
#[derive(InitSpace)]
pub struct Market {
    pub id: u64,
    pub pool: Pubkey,
    pub token_mint: Pubkey,
    /// Liquidity drop that counts as drained, in bps of the starting liquidity.
    pub threshold_bps: u16,
    pub start_liquidity_usd: u64,
    pub end_liquidity_usd: u64,
    pub start_ts: i64,
    pub end_ts: i64,
    pub yes_total: u64,
    pub no_total: u64,
    /// 0 open, 1 drained (YES won), 2 held (NO won).
    pub outcome: u8,
    pub bump: u8,
}

impl Market {
    pub fn is_drained(&self, liquidity_usd: u64) -> bool {
        let floor = (self.start_liquidity_usd as u128) * (10_000 - self.threshold_bps as u128) / 10_000;
        (liquidity_usd as u128) <= floor
    }
}

#[account]
#[derive(InitSpace)]
pub struct Position {
    pub market: Pubkey,
    pub user: Pubkey,
    pub yes: u64,
    pub no: u64,
    pub claimed: bool,
    pub bump: u8,
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(init, payer = authority, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(mint: Pubkey)]
pub struct PublishExitPrice<'info> {
    #[account(seeds = [b"config"], bump = config.bump, has_one = authority)]
    pub config: Account<'info, Config>,
    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + ExitPrice::INIT_SPACE,
        seeds = [b"exit", mint.as_ref()],
        bump
    )]
    pub exit_price: Account<'info, ExitPrice>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CreateMarket<'info> {
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = authority)]
    pub config: Account<'info, Config>,
    #[account(
        init,
        payer = authority,
        space = 8 + Market::INIT_SPACE,
        seeds = [b"market", config.market_count.to_le_bytes().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Bet<'info> {
    #[account(mut, seeds = [b"market", market.id.to_le_bytes().as_ref()], bump = market.bump)]
    pub market: Account<'info, Market>,
    #[account(
        init_if_needed,
        payer = user,
        space = 8 + Position::INIT_SPACE,
        seeds = [b"position", market.key().as_ref(), user.key().as_ref()],
        bump
    )]
    pub position: Account<'info, Position>,
    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Resolve<'info> {
    #[account(seeds = [b"config"], bump = config.bump, has_one = authority)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"market", market.id.to_le_bytes().as_ref()], bump = market.bump)]
    pub market: Account<'info, Market>,
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct Claim<'info> {
    #[account(mut, seeds = [b"market", market.id.to_le_bytes().as_ref()], bump = market.bump)]
    pub market: Account<'info, Market>,
    #[account(
        mut,
        seeds = [b"position", market.key().as_ref(), user.key().as_ref()],
        bump = position.bump,
        has_one = user,
        has_one = market
    )]
    pub position: Account<'info, Position>,
    #[account(mut)]
    pub user: Signer<'info>,
}

#[event]
pub struct ExitPricePublished {
    pub mint: Pubkey,
    pub price_e12: u64,
    pub safe_chunk_usd: u64,
    pub score: u8,
}

#[event]
pub struct MarketCreated {
    pub id: u64,
    pub pool: Pubkey,
    pub threshold_bps: u16,
    pub start_liquidity_usd: u64,
    pub end_ts: i64,
}

#[event]
pub struct MarketResolved {
    pub id: u64,
    pub outcome: u8,
    pub end_liquidity_usd: u64,
}

#[error_code]
pub enum ExitError {
    #[msg("Invalid arguments")]
    BadArgs,
    #[msg("Minimum bet is 0.001 SOL")]
    BetTooSmall,
    #[msg("Market is closed")]
    MarketClosed,
    #[msg("Market can't be resolved yet")]
    TooEarly,
    #[msg("Market isn't resolved yet")]
    NotResolved,
    #[msg("Already claimed")]
    AlreadyClaimed,
    #[msg("Arithmetic overflow")]
    Overflow,
}
