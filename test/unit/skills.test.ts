import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  DefaultPackageManager,
  loadSkillsFromDir,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import { afterAll, assert, beforeAll, expect, it } from "vite-plus/test";

const cwd = resolve(import.meta.dirname, "../..");
const dir = mkdtempSync(join(tmpdir(), "chains-skills-"));
const pkg = join(dir, "package");
const examples = new Map<string, string>();

afterAll(() => rmSync(dir, { recursive: true, force: true }));

beforeAll(async () => {
  const archive = execFileSync(
    "npm",
    ["pack", "--ignore-scripts", "--silent", "--pack-destination", dir],
    { cwd, encoding: "utf8" },
  );
  execFileSync("tar", ["-xzf", join(dir, archive.trim()), "-C", dir]);
  const manager = new DefaultPackageManager({
    cwd: dir,
    agentDir: dir,
    settingsManager: SettingsManager.inMemory(),
  });
  const resources = await manager.resolveExtensionSources([pkg]);
  const enabled = new Set(resources.skills.filter((item) => item.enabled).map((item) => item.path));
  const { skills, diagnostics } = loadSkillsFromDir({
    dir: join(pkg, "skills"),
    source: "package",
  });
  expect(diagnostics).toEqual([]);
  for (const skill of skills) {
    expect(enabled).toContain(skill.filePath);
    const example = /```js\n([\s\S]+?)```/u.exec(readFileSync(skill.filePath, "utf8"))?.[1];
    assert.isDefined(example, skill.name);
    examples.set(skill.name, example);
  }
  symlinkSync(join(cwd, "node_modules"), join(pkg, "node_modules"), "junction");
});

const address = `0x${"1".repeat(40)}`;

it.each([
  ["chains-address", `polygon ${address}\n${address}`],
  [
    "chains-codec",
    "p2pkh 77bff20c60e522dfaa3350c39b030a5d004e839a\n1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2",
  ],
  ["chains-identify", "Candidates: bitcoin"],
  ["chains-lookup", "polygon 0x89 eip155:137"],
  ["chains-register", "demo-network true true"],
  ["chains-txid", `ethereum 0x${"ab".repeat(32)}`],
])("runs the packaged %s example", (name, expected) => {
  const input = examples.get(name);
  assert.isDefined(input, name);
  const output = execFileSync(process.execPath, ["--input-type=module"], {
    cwd: pkg,
    input,
    encoding: "utf8",
  });
  expect(output).toContain(expected);
});
