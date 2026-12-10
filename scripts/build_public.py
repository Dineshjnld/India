"""Build the static IndiaMonitor edition, including all local map assets."""
import argparse
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]


def build(output):
    public = (ROOT / "web").resolve()
    output = output.resolve()
    if output.is_relative_to(public) or ROOT.is_relative_to(output):
        raise ValueError("Choose a separate output directory such as dist/.")
    shutil.copytree(public, output, dirs_exist_ok=True)
    shutil.copy2(ROOT / "briefs.json", output)
    page = output / "index.html"
    page.write_text(page.read_text(encoding="utf-8").replace("<html ", "<html data-public ", 1), encoding="utf-8")
    (output / ".nojekyll").touch()
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, nargs="?", default=ROOT / "dist")
    print(build(parser.parse_args().output))
