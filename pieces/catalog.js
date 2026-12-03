// =====================================================================================================================
// >>>>> START OF FILE: HangoutRoom/pieces/catalog.js <<<<<
// Every piece made for the site, by folder: name -> its file in pieces/. Each piece's file has build(), which returns
// the piece (meters, standing on y = 0, centered). The Workshop's object loader (key 1) lists these; the gallery
// imports the same files, so what you see in the Workshop is what goes in the room.
// =====================================================================================================================
export const OBJECTS = {
  'Gallery': {
    'Marble table': 'marbletable.js',
    'Gold thread jewel (8x close-up)': 'goldjewel.js',
    'Summoning circle': 'summoningplate.js',
    'Marble throne': 'throne.js',
    'Game curtain (cycles by itself)': 'curtain.js',
    'Hanging lamp': 'hanginglamp.js',
    'Checkerboard, set for a game': 'gameboard.js',
    'Portal node (2.5x close-up)': 'portalnode.js',
    'Den vanish (loops, with nodes)': 'denvanish.js',
    'Board forming (loops)': 'summon.js',
    'Othello board (crystal and gold)': 'othelloboard.js',
    'Othello game (plays itself)': 'othellodisc.js',
    'Portal frame (3x close-up)': 'portalframe.js'
  },
  'Billiard Room': {
    'Pool table (black and red)': 'pooltable.js',
    'Pool set (balls, cue, triangle, chalk)': 'poolset.js',
    'Silk lantern (sways)': 'silklantern.js',
    'Round lanterns (small, tall, small)': 'roundlantern.js',
    'Cue rack (black, seven cues)': 'cuerack.js',
    'Score counter': 'scorecounter.js',
    '8 ball button (3x close-up)': 'swapbutton.js'
  },
  'Rooms': {
    'Holodeck dome (small, forms by itself)': 'holodome.js'
  }
};
// >>>>> END OF FILE: HangoutRoom/pieces/catalog.js <<<<<
