"""Stage only the API and its Python dependencies for Wrangler."""

from pathlib import Path
import shutil
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
config = root / "deploy" / "cloudflare"
project = root / ".wrangler" / "python-api"
source = project / "src"
backend = source / "backend"

backend.mkdir(parents=True, exist_ok=True)
for file in ("wrangler.toml", "pyproject.toml", "uv.lock", "pylock.toml"):
    shutil.copyfile(config / file, project / file)
shutil.copyfile(config / "cloudflare_api.py", source / "cloudflare_api.py")
for file in ("assistant.py", "corridor.py", "server.py", "simulation.py", "transport.py"):
    shutil.copyfile(root / "backend" / file, backend / file)

sys.exit(subprocess.call(["uv", "run", "pywrangler", *sys.argv[1:]], cwd=project))
