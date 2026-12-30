import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  DefaultPackageManager,
  loadSkillsFromDir,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import { assert, expect, it } from "vite-plus/test";

it("ships a runnable skill showing the same address on Polygon and Ethereum", async () => {
  const cwd = resolve(import.meta.dirname, "../..");
  const dir = mkdtempSync(join(tmpdir(), "chains-skills-"));
  try {
    const archive = execFileSync(
      "npm",
      ["pack", "--ignore-scripts", "--silent", "--pack-destination", dir],
      {
        cwd,
        encoding: "utf8",
      },
    );
    execFileSync("tar", ["-xzf", join(dir, archive.trim()), "-C", dir]);
    const pkg = join(dir, "package");
    const manager = new DefaultPackageManager({
      cwd: dir,
      agentDir: dir,
      settingsManager: SettingsManager.inMemory(),
    });
    const resources = await manager.resolveExtensionSources([pkg]);
    const { skills } = loadSkillsFromDir({ dir: join(pkg, "skills"), source: "package" });
    const skill = skills.find(({ name }) => name === "chains-address");
    assert.isDefined(skill);
    expect(resources.skills).toContainEqual(
      expect.objectContaining({ path: skill.filePath, enabled: true }),
    );
    const example = /```js\n([\s\S]+?)```/u.exec(readFileSync(skill.filePath, "utf8"))?.[1];
    assert.isDefined(example);
    symlinkSync(join(cwd, "node_modules"), join(pkg, "node_modules"), "junction");
    const result = execFileSync(process.execPath, ["--input-type=module"], {
      cwd: pkg,
      input: example,
      encoding: "utf8",
    });
    const address = `0x${"1".repeat(40)}`;
    expect(result.trim()).toBe(`polygon ${address}\n${address}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
