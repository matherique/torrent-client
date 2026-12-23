import bencode from "bencode";
import crypto from "crypto";

import { TorrentInfo, TorrentPices } from "../types";
import { createLogger } from "../logger";

const log = createLogger("Torrent");

export const BLOCK_LEN = Math.pow(2, 14);

export default class Torrent {
  protected data: TorrentInfo;

  constructor(content: Buffer) {
    this.data = this.decode(content);
  }

  public getTracker(): URL {
    return new URL(this.data.announce.toString("utf8"));
  }

  public getPiecesSize(): number {
    return this.data.info.pieces.length;
  }

  public getInfo(): TorrentPices {
    return this.data.info;
  }

  public decode(content: Buffer): TorrentInfo {
    log("Decode torrent File");
    return bencode.decode(content) as TorrentInfo;
  }

  public getInfoHash(): Buffer {
    const info = bencode.encode(this.data.info);
    return crypto.createHash("sha1").update(info).digest();
  }

  public getSize(): Buffer {
    let size = this.data.info.length;

    if (this.data.info.files) {
      size = this.data.info.files.map((file) => file.length).reduce((a, b) => a + b)
    }

    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(size));
    return buf;
  }

  public pieceLen(index: number): number {
    const totalLength = Number(this.getSize().readBigUInt64BE());
    const pieceLength = this.getInfo()["piece length"];

    const lastPieceLength = totalLength % pieceLength;
    const lastPieceIndex = Math.floor(totalLength / pieceLength);

    return lastPieceIndex === index ? lastPieceLength : pieceLength;
  }

  public blocksPerPieces(index: number): number {
    const pieceLength = this.pieceLen(index);
    return Math.ceil(pieceLength / BLOCK_LEN);
  }

  public blockLen(pieceIndex: number, blockIndex: number): number { 
    const pieceLength = this.pieceLen(pieceIndex);

    const lastPieceLength = pieceLength % BLOCK_LEN;
    const lastPieceIndex = Math.floor(pieceLength / BLOCK_LEN);

    return blockIndex === lastPieceIndex ? lastPieceLength : BLOCK_LEN;
  }
}
