# Entwicklungswerkzeug: fügt Screenshots zu einem Kontaktbogen zusammen. Aufruf: sheet.py <ziel> <spalten> <breite> <bilder...>
import sys
from PIL import Image
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
ims = [Image.open(p).convert('RGB') for p in sys.argv[4:]]
ims = [i.resize((w, round(i.height * w / i.width))) for i in ims]
h = max(i.height for i in ims); rows = -(-len(ims) // cols)
sheet = Image.new('RGB', (cols * w, rows * h), (40, 40, 40))
for n, i in enumerate(ims): sheet.paste(i, ((n % cols) * w, (n // cols) * h))
sheet.save(out)
