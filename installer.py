"""Entry point for the self-contained CORNER Arena installer."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile


def matches(path, digest):
    return path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest() == digest


def install(archive, parent):
    with zipfile.ZipFile(archive) as bundle:
        files = json.loads(bundle.read('runtime.json'))
        if not {'start.py', 'dist/index.html', 'Windows.cmd', 'macOS.command'} <= files.keys():
            raise ValueError('Incomplete installer')
        for name in files:
            path = Path(name)
            if path.is_absolute() or path.drive or '..' in path.parts or '\\' in name or ':' in name:
                raise ValueError('Invalid file path')
        parent.mkdir(parents=True, exist_ok=True)
        target = parent / 'CORNER Arena'
        n = 1
        while target.exists() or target.is_symlink():
            if target.is_dir() and not target.is_symlink() and all(
                matches(target / name, digest) for name, digest in files.items()
            ):
                return target
            n += 1
            target = parent / ('CORNER Arena ' + str(n))
        with tempfile.TemporaryDirectory(dir=parent) as tmp:
            stage = Path(tmp) / 'game'
            for name, digest in files.items():
                path = stage / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(bundle.read('payload/' + name))
                if not matches(path, digest):
                    raise ValueError('File verification failed for ' + name)
            (stage / 'macOS.command').chmod(0o755)
            stage.rename(target)
        return target


def main():
    parser = argparse.ArgumentParser(description='Install and open CORNER Arena locally')
    parser.add_argument('--parent', type=Path, default=Path.home())
    parser.add_argument('--no-launch', action='store_true')
    args = parser.parse_args()
    if sys.version_info < (3, 8):
        sys.exit('Please install Python 3.8 or newer.')
    try:
        target = install(sys.argv[0], args.parent)
    except (OSError, ValueError, KeyError, zipfile.BadZipFile) as exc:
        sys.exit('Installation failed. Check free space and the installer file. ' + str(exc))
    print('Game ready in', target, flush=True)
    if not args.no_launch:
        try:
            return subprocess.call([sys.executable, '-I', '-u', 'start.py'], cwd=target)
        except KeyboardInterrupt:
            return 0


if __name__ == '__main__':
    sys.exit(main())
