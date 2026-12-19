/**
 * 把 dist/ + manifest.json 打成可分发的 .toolpkg（zip）。
 *
 * 不依赖系统 zip 命令：用 Node 的 deflateRaw 自己写 zip 结构，
 * 这样在任何环境（含 Android 上的 Linux 终端）都能打包。
 *
 * 用法：node scripts/pack.js
 * 产物：release/<toolpkg_id>-<version>.toolpkg
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const manifestPath = path.join(root, "manifest.json");
const releaseDir = path.join(root, "release");

if (!fs.existsSync(manifestPath)) {
    console.error("[pack] manifest.json not found");
    process.exit(1);
}
if (!fs.existsSync(dist)) {
    console.error("[pack] dist/ not found, run `npm run build` first");
    process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const pkgId = manifest.toolpkg_id;
const version = manifest.version;

if (!pkgId || !version) {
    console.error("[pack] manifest.json must contain toolpkg_id and version");
    process.exit(1);
}

/** 收集要打包的条目：manifest.json + dist/ + resources/ + 二次开发源码，排除 release/ 与 node_modules。 */
const INCLUDE_FILES = ["manifest.json", "package.json", "tsconfig.json", "README.md", "LICENSE", ".gitignore"];
const INCLUDE_DIRS = ["dist", "resources", "src", "scripts"];

function collect() {
    const entries = [];
    const pushFile = (abs) => entries.push({ name: path.relative(root, abs).split(path.sep).join("/"), abs });
    for (const name of INCLUDE_FILES) {
        const abs = path.join(root, name);
        if (fs.existsSync(abs) && fs.statSync(abs).isFile())
            pushFile(abs);
    }
    const walk = (dir) => {
        for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
            const abs = path.join(dir, item.name);
            if (item.isDirectory())
                walk(abs);
            else if (item.isFile())
                pushFile(abs);
        }
    };
    for (const name of INCLUDE_DIRS) {
        const abs = path.join(root, name);
        if (fs.existsSync(abs) && fs.statSync(abs).isDirectory())
            walk(abs);
    }
    return entries;
}

const CRC_TABLE = (() => {
    const table = new Int32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++)
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[i] = c;
    }
    return table;
})();

function crc32(buf) {
    let c = 0 ^ -1;
    for (let i = 0; i < buf.length; i++)
        c = (c >>> 8) ^ CRC_TABLE[(c ^ buf[i]) & 0xff];
    return (c ^ -1) >>> 0;
}

function dosTime(date) {
    const time = ((date.getHours() & 0x1f) << 11)
        | ((date.getMinutes() & 0x3f) << 5)
        | ((date.getSeconds() / 2) & 0x1f);
    const day = (((date.getFullYear() - 1980) & 0x7f) << 9)
        | (((date.getMonth() + 1) & 0x0f) << 5)
        | (date.getDate() & 0x1f);
    return { time, day };
}

function buildZip(entries) {
    const locals = [];
    const centrals = [];
    let offset = 0;
    const { time, day } = dosTime(new Date());

    for (const entry of entries) {
        const raw = fs.readFileSync(entry.abs);
        const deflated = zlib.deflateRawSync(raw, { level: 9 });
        const useDeflate = deflated.length < raw.length;
        const data = useDeflate ? deflated : raw;
        const method = useDeflate ? 8 : 0;
        const crc = crc32(raw);
        const nameBuf = Buffer.from(entry.name, "utf8");

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);          // version needed
        local.writeUInt16LE(0x0800, 6);      // UTF-8 标志
        local.writeUInt16LE(method, 8);
        local.writeUInt16LE(time, 10);
        local.writeUInt16LE(day, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(raw.length, 22);
        local.writeUInt16LE(nameBuf.length, 26);
        local.writeUInt16LE(0, 28);
        locals.push(local, nameBuf, data);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);        // version made by
        central.writeUInt16LE(20, 6);        // version needed
        central.writeUInt16LE(0x0800, 8);
        central.writeUInt16LE(method, 10);
        central.writeUInt16LE(time, 12);
        central.writeUInt16LE(day, 14);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(raw.length, 24);
        central.writeUInt16LE(nameBuf.length, 28);
        central.writeUInt16LE(0, 30);
        central.writeUInt16LE(0, 32);
        central.writeUInt16LE(0, 34);
        central.writeUInt16LE(0, 36);
        central.writeUInt32LE(0, 38);
        central.writeUInt32LE(offset, 42);
        centrals.push(central, nameBuf);

        offset += local.length + nameBuf.length + data.length;
    }

    const centralBuf = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(0, 4);
    end.writeUInt16LE(0, 6);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(centralBuf.length, 12);
    end.writeUInt32LE(offset, 16);
    end.writeUInt16LE(0, 20);

    return Buffer.concat([...locals, centralBuf, end]);
}

const entries = collect();
const zip = buildZip(entries);

fs.mkdirSync(releaseDir, { recursive: true });
const target = path.join(releaseDir, `${pkgId}-${version}.toolpkg`);
fs.writeFileSync(target, zip);

console.log(`[pack] ${path.relative(root, target)} (${zip.length} bytes, ${entries.length} entries)`);