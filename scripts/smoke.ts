import assert from "assert";
import bencode from "bencode";

import Message from "../src/message";
import Pieces from "../src/download/pieces";
import Queue from "../src/download/queue";
import Torrent, { BLOCK_LEN } from "../src/torrent/torrent";

function sizeToBe64(value: number): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(value));
  return buf;
}

function run(): void {
  const pieceLength = 16384;
  const pieces = Buffer.alloc(40);
  const singleLength = 100000;

  const single = new Torrent(
    bencode.encode({
      announce: "udp://tracker.example.com:1337",
      info: {
        name: "single.bin",
        length: singleLength,
        "piece length": pieceLength,
        pieces,
      },
    }),
  );

  const expectedSingle = sizeToBe64(singleLength);
  assert.strictEqual(single.getSize().length, 8);
  assert.ok(single.getSize().equals(expectedSingle));
  assert.strictEqual(single.pieceLen(0), pieceLength);
  assert.strictEqual(single.pieceLen(6), singleLength % pieceLength);
  assert.strictEqual(single.blocksPerPieces(0), Math.ceil(pieceLength / BLOCK_LEN));
  assert.strictEqual(single.getTracker().hostname, "tracker.example.com");
  assert.strictEqual(single.getTracker().port, "1337");

  const files = [
    { length: 25000, path: ["a.bin"] },
    { length: 15000, path: ["b.bin"] },
  ];
  const multiLength = files.reduce((sum, file) => sum + file.length, 0);
  const multi = new Torrent(
    bencode.encode({
      announce: "http://tracker.example.com:80/announce",
      info: {
        name: "multi",
        files,
        "piece length": pieceLength,
        pieces,
      },
    }),
  );

  assert.ok(multi.getSize().equals(sizeToBe64(multiLength)));
  assert.strictEqual(multi.pieceLen(0), pieceLength);
  assert.strictEqual(multi.pieceLen(2), multiLength % pieceLength);
  assert.strictEqual(multi.blockLen(0, 0), BLOCK_LEN);

  const handshake = new Message(1).setHandshake(single);
  assert.strictEqual(handshake.length, 68);
  assert.strictEqual(handshake.readUInt8(0), 19);
  assert.strictEqual(handshake.toString("utf8", 1, 20), "BitTorrent protocol");
  assert.ok(new Message(1).isHandshake(handshake));

  const pieceState = new Pieces(single);
  assert.strictEqual(pieceState.getRequested().length, pieceState.getRecieved().length);
  assert.ok(!pieceState.isDone());

  const queue = new Queue(single);
  queue.queue(0);
  assert.ok(queue.length() > 0);
  const block = queue.deque();
  assert.strictEqual(block.index, 0);
  assert.strictEqual(block.begin, 0);
  assert.strictEqual(block.length, BLOCK_LEN);

  console.log("smoke: torrent size, piece length, tracker URL, message, pieces, queue ok");
}

run();
