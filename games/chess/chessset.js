// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/chess/chessset.js <<<<<
// The whole chess set: the board (chessboard.js) with all 32 pieces (chesspieces.js) in their starting places.
// White sits at +x (as at Olympus's table), Black at -x, each facing the other.
//   makeChessSet({ size })   gives back { group, board, pieces }: pieces is a list of { kind, side, file, rank, group }
//   build()                  the Workshop's look at it
// =====================================================================================================================
import * as THREE from 'three';
import { makeChessBoard } from './chessboard.js';
import { makePiece, alive } from './chesspieces.js';

const BACK = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];

export function makeChessSet({ size = 1.15 } = {}) {
  const group = new THREE.Group();
  const board = makeChessBoard({ size });
  group.add(board.group);
  const pieces = [], materials = [];
  const put = (kind, side, file, rank) => {
    const p = makePiece(kind, side, board.CELL);
    p.group.position.copy(board.square(file, rank));
    p.group.rotation.y = kind === 'knight' ? (file < 4 ? 0 : Math.PI) : side === 'white' ? Math.PI / 2 : -Math.PI / 2;   // (facing the other side; knights side on, turned in)
    group.add(p.group);
    materials.push(...p.materials);
    pieces.push({ kind, side, file, rank, group: p.group });
  };
  for (let f = 0; f < 8; f++) {
    put(BACK[f], 'white', f, 0); put('pawn', 'white', f, 1);
    put('pawn', 'black', f, 6); put(BACK[f], 'black', f, 7);
  }
  alive(group, materials);
  return { group, board, pieces };
}

export function build() { return makeChessSet({ size: 1.15 }).group; }
// >>>>> END OF FILE: Haven/games/chess/chessset.js <<<<<
