// Rebuilds the toolbar icons (public/icons/16, 32, 48, 128 .png) and the panel's mascot picture from the mascot source:
//   node scripts/make-icons.cjs            uses public/mascot/hoppy.png when it exists (the artist's original), else hoppy.svg
// A PNG is resized with macOS `sips`; the SVG is drawn by a headless Chrome (CHROME=<binary> to name it) on a transparent page.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const mascot = path.join(root, 'public/mascot')
const icons = path.join(root, 'public/icons')
const SIZES = [16, 32, 48, 128]
const png = path.join(mascot, 'hoppy.png')
const svg = path.join(mascot, 'hoppy.svg')
fs.mkdirSync(icons, { recursive: true })

if (fs.existsSync(png)) {
  for (const size of SIZES) execFileSync('sips', ['-z', String(size), String(size), png, '--out', path.join(icons, `${size}.png`)], { stdio: 'ignore' })
  console.log('icons from hoppy.png')
} else {
  const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hoppy-icons-'))
  try {
    for (const size of SIZES) {
      const page = path.join(tmp, `${size}.html`)
      fs.writeFileSync(page, `<!doctype html><style>html,body{margin:0;background:transparent}img{display:block;width:${size}px;height:${size}px}</style><img src="file://${svg}">`)
      execFileSync(chrome, ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--default-background-color=00000000', `--window-size=${size},${size}`, `--screenshot=${path.join(icons, `${size}.png`)}`, `file://${page}`], { stdio: 'ignore' })
    }
    console.log('icons from hoppy.svg')
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
}
