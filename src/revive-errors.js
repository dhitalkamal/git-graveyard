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
