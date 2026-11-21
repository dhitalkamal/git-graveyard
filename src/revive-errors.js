// every error a user can fix extends ReviveError, and the cli exits 1 for it
export class ReviveError extends Error {
  constructor(message) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class BranchBlocked extends ReviveError {
  constructor(name, blocking) {
    super(`cannot create branch ${name}: ref ${blocking} is in the way. Rename or delete that ref, then run revive again.`);
    this.blocking = blocking;
  }
}

export class NoFreeName extends ReviveError {
  constructor(base) {
    super(`no free branch name for ${base}. Delete old graveyard/ branches, then run revive again.`);
  }
}

export class PathClash extends ReviveError {
  constructor(id, path) {
    super(`cannot revive ${id}: ${path} already exists in HEAD. Nothing was created. Run graveyard show ${id} to read the blob instead.`);
    this.path = path;
  }
}

export class BareRepo extends ReviveError {
  constructor(dir) {
    super(`bare repository: ${dir}. Run graveyard revive from a repo with a work tree.`);
  }
}

export class Pruned extends ReviveError {
  constructor(id, sha) {
    super(`cannot revive ${id}: object ${sha.slice(0, 7)} was pruned by git. Nothing was created.`);
    this.sha = sha;
  }
}
