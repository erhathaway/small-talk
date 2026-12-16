// A timeout can come from an intermediary after the change was applied.
export function directoryRejected(status: number) {
  return status >= 400 && status < 500 && status !== 408;
}

// The directory can commit a deletion even when the caller never receives
// the response. Check the identity itself before reporting the outcome.
type Operation =
  | "password"
  | "password_unconfirmed"
  | "sessions"
  | "sessions_unconfirmed"
  | "delete"
  | "delete_unconfirmed";
export async function finishDirectoryChange(
  result: {
    password?: "password" | "password_unconfirmed";
    sessionsRevoked: boolean;
    sessionsDeclined?: boolean;
    removing: boolean;
  },
  identityExists: () => Promise<boolean>,
  record: (operation: Operation) => Promise<void>,
  cleanup: () => Promise<void>,
) {
  const operations: Operation[] = [];
  if (result.password) operations.push(result.password);
  if (result.sessionsRevoked) operations.push("sessions");
  else if (!result.removing && !result.sessionsDeclined)
    operations.push("sessions_unconfirmed");
  let deletion: "absent" | "present" | "unknown" | undefined;
  if (result.removing) {
    try {
      deletion = (await identityExists()) ? "present" : "absent";
    } catch {
      deletion = "unknown";
    }
    if (deletion !== "present")
      operations.push(deletion === "absent" ? "delete" : "delete_unconfirmed");
  }
  // Only database-queued files can be removed. Even when verification is
  // unavailable cleanup is safe, and neither task depends on the other.
  const audits = Promise.allSettled(
    operations.map(async (operation) => record(operation)),
  );
  let cleanupFailed = false;
  try {
    if (deletion === "absent" || deletion === "unknown") await cleanup();
  } catch {
    // A cleanup error alone says nothing about whether Auth removed the login.
    cleanupFailed = true;
  }
  return {
    deletion,
    cleanupFailed,
    audited: (await audits).every((r) => r.status === "fulfilled"),
  };
}
