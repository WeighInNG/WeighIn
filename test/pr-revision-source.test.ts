import { describe, expect, it, vi } from "vitest";
import { createOctokitRevisionSource } from "../src/pr-revision-source";

function mockOctokit() {
  return {
    rest: {
      pulls: { get: vi.fn() },
      git: { getCommit: vi.fn() },
    },
  };
}

describe("createOctokitRevisionSource", () => {
  it("forwards pull parameters and returns the current head SHA", async () => {
    const octokit = mockOctokit();
    octokit.rest.pulls.get.mockResolvedValue({
      data: { head: { sha: "a".repeat(40) } },
    });

    const source = createOctokitRevisionSource(
      octokit as Parameters<typeof createOctokitRevisionSource>[0],
      "WeighInNG",
      "WeighIn",
    );

    await expect(source.getCurrentHeadSha(42)).resolves.toBe("a".repeat(40));
    expect(octokit.rest.pulls.get).toHaveBeenCalledWith({
      owner: "WeighInNG",
      repo: "WeighIn",
      pull_number: 42,
    });
  });

  it("maps zero, one, and two commit parents in order", async () => {
    const octokit = mockOctokit();
    octokit.rest.git.getCommit
      .mockResolvedValueOnce({ data: { parents: [] } })
      .mockResolvedValueOnce({ data: { parents: [{ sha: "b".repeat(40) }] } })
      .mockResolvedValueOnce({
        data: {
          parents: [{ sha: "c".repeat(40) }, { sha: "d".repeat(40) }],
        },
      });

    const source = createOctokitRevisionSource(
      octokit as Parameters<typeof createOctokitRevisionSource>[0],
      "WeighInNG",
      "WeighIn",
    );

    await expect(source.getCommitParents("root")).resolves.toEqual([]);
    await expect(source.getCommitParents("one-parent")).resolves.toEqual([
      "b".repeat(40),
    ]);
    await expect(source.getCommitParents("merge")).resolves.toEqual([
      "c".repeat(40),
      "d".repeat(40),
    ]);

    expect(octokit.rest.git.getCommit).toHaveBeenNthCalledWith(1, {
      owner: "WeighInNG",
      repo: "WeighIn",
      commit_sha: "root",
    });
  });

  it("propagates rejected pull and commit requests unchanged", async () => {
    const octokit = mockOctokit();
    const pullError = new Error("pull lookup failed");
    const commitError = new Error("commit lookup failed");
    octokit.rest.pulls.get.mockRejectedValue(pullError);
    octokit.rest.git.getCommit.mockRejectedValue(commitError);

    const source = createOctokitRevisionSource(
      octokit as Parameters<typeof createOctokitRevisionSource>[0],
      "WeighInNG",
      "WeighIn",
    );

    await expect(source.getCurrentHeadSha(7)).rejects.toBe(pullError);
    await expect(source.getCommitParents("a".repeat(40))).rejects.toBe(
      commitError,
    );
  });
});
