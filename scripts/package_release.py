import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
EXTENSION_FILES = (
    "extension/background.js",
    "extension/content.css",
    "extension/content.js",
    "extension/icons/16.png",
    "extension/icons/32.png",
    "extension/icons/48.png",
    "extension/icons/128.png",
    "extension/manifest.json",
    "extension/options.css",
    "extension/options.html",
    "extension/options.js",
    "extension/provider.js",
    "extension/settings.js",
)
SOURCE_FILES = (
    ".gitignore",
    "README.md",
    "RELEASE_NOTES.md",
    "scripts/package_release.py",
    "tests/browser-smoke.cjs",
    "tests/problem-page.html",
)


def write_archive(destination, files):
    with ZipFile(destination, "w") as archive:
        for name, content in sorted(files.items()):
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, content, compress_type=ZIP_DEFLATED, compresslevel=9)

    print(destination.relative_to(ROOT))


def main():
    extension = {name: (ROOT / name).read_bytes() for name in EXTENSION_FILES}
    source = {name: (ROOT / name).read_bytes() for name in SOURCE_FILES}
    version = json.loads(extension["extension/manifest.json"])["version"]

    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    write_archive(output / f"leetcode-ja-edge-{version}.zip", extension | {"README.md": source["README.md"]})
    write_archive(output / f"leetcode-ja-source-{version}.zip", extension | source)


if __name__ == "__main__":
    main()
