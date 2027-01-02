# Builds the single-file app (index.html) from the sources in src/.
# Usage: python3 build.py [output.html]   (default: index.html)
import sys, os
src = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
read = lambda name: open(os.path.join(src, name), encoding='utf-8').read()
shell = read('shell.html')
dsp = read('dsp.js').replace("if (typeof module !== 'undefined') module.exports = DSP;", '')
app = '\n'.join(read(n) for n in ['app.js', 'fird.js', 'drv.js', 'amp.js', 'ws.js', 'lim.js', 'sync.js', 'rew.js', 'vx.js', 'tpl.js', 'xo.js', 'dd.js', 'firtab.js', 'infir.js', 'sys.js', 'setup.js', 'ui.js'])
out = shell.replace('/*DSP*/', read('i18n.js') + '\n' + dsp).replace('/*APP*/', app)
open(sys.argv[1] if len(sys.argv) > 1 else 'index.html', 'w', encoding='utf-8').write(out)
