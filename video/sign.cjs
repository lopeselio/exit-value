// Signs a base64 transaction with the demo devnet key (.demo-devnet.json). stdin: base64, stdout: signed base64.
const fs = require("fs");
const path = require("path");
const req = require("module").createRequire(path.join(__dirname, "..", "package.json"));
const { Keypair, Transaction, VersionedTransaction } = req("@solana/web3.js");
const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(__dirname, ".demo-devnet.json"), "utf8"))));
const buf = Buffer.from(fs.readFileSync(0, "utf8").trim(), "base64");
let out;
try {
  const tx = VersionedTransaction.deserialize(buf);
  tx.sign([kp]);
  out = Buffer.from(tx.serialize());
} catch {
  const tx = Transaction.from(buf);
  tx.partialSign(kp);
  out = tx.serialize({ requireAllSignatures: false });
}
process.stdout.write(out.toString("base64"));
