// user errors of the ward commands; the cli gives them exit 1
export class WardError extends Error {
  constructor(message) {
    super(message);
    this.name = 'WardError';
  }
}

export class BareRepo extends WardError {
  constructor(dir) {
    super(`bare repository: ${dir}. Run graveyard ward from a repo with a work tree.`);
    this.name = 'BareRepo';
  }
}

export class NoDirectory extends WardError {
  constructor(dir) {
    super(`directory not found: ${dir}. Run graveyard from a directory that exists.`);
    this.name = 'NoDirectory';
  }
}

export class InstallFailed extends WardError {
  constructor(path, why) {
    super(`${path} is not valid JSON: ${why}. Fix the file, then run install again.`);
    this.name = 'InstallFailed';
  }
}

// a bug, not a user error: the ward asked for a git command it must never run
export class GitRefused extends Error {
  constructor(args, who) {
    super(`git ${args.join(' ')} is not allowed in the ward ${who}. Only the listed forms may run. Report this as a bug.`);
    this.name = 'GitRefused';
  }
}
