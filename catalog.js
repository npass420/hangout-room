// =====================================================================================================================
// >>>>> START OF FILE: Haven/catalog.js <<<<<
// Haven's pieces for the Workshop's object loader (Objects tab, project Haven): name -> its file, from the Haven
// folder. Each file has build(), which returns the piece (meters, standing on y = 0, centered); the rooms and games
// import the same files, so what you see in the Workshop is what goes in. A file with states names its piece after
// a # (T steps the states).
// =====================================================================================================================
export const OBJECTS = {
  'Arcade': {
    'Arcade cabinet (egg pod, amethyst crystal)': 'rooms/arcade/cabinet.js'
  },
  'Star Shooter': {
    'Ship (T: wings, shield)': 'games/shooter/ship.js#ship'
  },
  'Chess': {
    'Chess set (on its board)': 'games/chess/chessset.js',
    'Chess board': 'games/chess/chessboard.js',
    'Chess king (T: white, black)': 'games/chess/chesspieces.js#king',
    'Chess queen (T: white, black)': 'games/chess/chesspieces.js#queen',
    'Chess rook (T: white, black)': 'games/chess/chesspieces.js#rook',
    'Chess bishop (T: white, black)': 'games/chess/chesspieces.js#bishop',
    'Chess knight (T: white, black)': 'games/chess/chesspieces.js#knight',
    'Chess pawn (T: white, black)': 'games/chess/chesspieces.js#pawn'
  },
  'Gallery': {
    'Card table (red wood, rubies)': 'rooms/gallery/cardtable.js',
    'Card table chair': 'rooms/gallery/cardchair.js'
  }
};
// >>>>> END OF FILE: Haven/catalog.js <<<<<
