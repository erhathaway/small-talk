<script lang="ts">
  import Search from "@lucide/svelte/icons/search";
  import Check from "@lucide/svelte/icons/check";
  import Clock from "@lucide/svelte/icons/clock";
  import type { PageData } from "./$types";
  let { users, canManage }: { users: PageData["users"]; canManage: boolean } =
    $props();
  import UserActions from "./UserActions.svelte";
  const statuses = ["All", "Pending", "Registered"] as const;
  let filter = $state<(typeof statuses)[number]>("All");
  let search = $state("");
  let pending = $derived(users.filter((item) => !item.registered).length);
  let counts = $derived({
    All: users.length,
    Pending: pending,
    Registered: users.length - pending,
  });
  let visible = $derived(
    users.filter((item) => {
      const status = item.registered ? "Registered" : "Pending";
      return (
        (filter === "All" || filter === status) &&
        item.email.includes(search.trim().toLowerCase())
      );
    }),
  );
  const date = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
</script>

<section aria-label="Users">
  <div class="tools">
    <div class="filters" role="group" aria-label="Filter users">
      {#each statuses as status (status)}
        <button
          aria-pressed={filter === status}
          onclick={() => (filter = status)}
        >
          {status} <span>{counts[status]}</span>
        </button>
      {/each}
    </div>
    <label>
      <Search /><input
        type="search"
        placeholder="Search email"
        aria-label="Search users by email"
        bind:value={search}
      />
    </label>
  </div>
  {#if visible.length}
    <table>
      <thead>
        <tr>
          <th>Email</th><th>Added</th><th>Status</th><th aria-label="Actions"
          ></th>
        </tr>
      </thead>
      <tbody>
        {#each visible as item (item.directoryId ?? item.requestId)}
          <tr>
            <td>
              {item.email}
              <small>
                {item.self
                  ? "You"
                  : !item.requestId
                    ? "Account"
                    : item.createdByAdmin
                      ? "Direct account"
                      : "Invitation"} · {item.admin
                  ? "Provider + Admin"
                  : item.requestedAdmin
                    ? "Admin requested"
                    : "Provider"}
              </small>
            </td>
            <td>
              <time datetime={new Date(item.date).toISOString()}>
                {date.format(new Date(item.date))}
              </time>
            </td>
            <td>
              {#if item.registered}<span class="badge">
                  <Check />Registered
                </span>{:else}<span class="badge waiting">
                  <Clock />Pending
                </span>{/if}
            </td>
            <td>
              {#if canManage && !item.self}<UserActions {item} />{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <div class="empty" role="status">
      {#if !users.length}No users yet. Approved addresses will appear here.
      {:else}No matching users. <button
          onclick={() => {
            filter = "All";
            search = "";
          }}
        >
          Clear filters
        </button>{/if}
    </div>
  {/if}
</section>

<style>
  small {
    display: block;
    color: var(--muted);
    margin-top: 0.2rem;
  }
  section {
    margin-top: 2.25rem;
  }
  .tools,
  .filters,
  .filters button,
  .badge {
    display: flex;
    align-items: center;
  }
  .tools {
    justify-content: space-between;
    gap: 1rem;
    border-bottom: 1px solid var(--edge);
  }
  .filters {
    gap: 1.15rem;
  }
  .filters button {
    padding: 0.8rem 0.1rem;
    gap: 0.38rem;
    font-size: 0.89rem;
    border-bottom: 3px solid transparent;
    color: var(--muted);
  }
  .filters button:hover {
    border-color: var(--line);
  }
  .filters [aria-pressed="true"] {
    font-weight: 650;
    border-color: var(--ink);
    color: var(--ink);
  }
  .filters span {
    min-width: 1.35rem;
    padding: 0.1rem 0.35rem;
    border-radius: 2rem;
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
    background: var(--canvas);
  }
  [aria-pressed="true"] span {
    background: var(--lemon);
  }
  label {
    position: relative;
    width: 11rem;
    margin-bottom: 0.45rem;
  }
  label :global(svg) {
    position: absolute;
    top: 50%;
    left: 0.65rem;
    transform: translateY(-50%);
    width: 1rem;
    color: var(--muted);
  }
  input {
    font-size: 0.85rem;
    padding: 0.52rem 0.5rem 0.52rem 2rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    text-align: left;
  }
  th,
  td {
    padding: 0.9rem 0.25rem;
    border-bottom: 1px solid var(--line);
  }
  th {
    font-size: 0.77rem;
    font-weight: 550;
    color: var(--muted);
  }
  td {
    font-size: 0.87rem;
    overflow-wrap: anywhere;
  }
  td:nth-child(2) {
    font-size: 0.81rem;
    color: var(--muted);
  }
  th:nth-child(2) {
    width: 8rem;
  }
  th:last-child,
  td:last-child {
    width: 2.6rem;
    text-align: right;
  }
  th:nth-child(3) {
    width: 7rem;
    text-align: right;
    padding-right: 0.7rem;
  }
  .badge {
    margin-left: auto;
    justify-content: center;
    gap: 0.32rem;
    width: 6.45rem;
    font-size: 0.75rem;
    font-weight: 510;
    background: #e7eae1;
    color: #344536;
    border-radius: 2rem;
    padding: 0.3rem 0.4rem;
  }
  .waiting {
    background: var(--lemon);
    color: #53420c;
  }
  .empty {
    text-align: center;
    padding: 3rem 0;
    color: var(--muted);
    font-size: 0.88rem;
  }
  .empty button {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  @media (max-width: 700px) {
    .tools {
      flex-direction: column-reverse;
      align-items: stretch;
      gap: 0;
    }
    label {
      width: 100%;
    }
    .filters {
      justify-content: space-between;
      gap: 0.2rem;
    }
    .filters button {
      font-size: 0.85rem;
      gap: 0.25rem;
    }
    thead {
      position: absolute;
      clip-path: inset(50%);
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    tr {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      align-items: center;
      gap: 0.3rem 0.7rem;
      padding: 1rem 0;
      border-bottom: 1px solid var(--line);
    }
    td {
      padding: 0;
      border: 0;
    }
    td:last-child {
      grid-column: 3;
      grid-row: 1/3;
    }
    td:nth-child(3) {
      grid-column: 2;
      grid-row: 1/3;
    }
    td:nth-child(2)::before {
      content: "Added ";
    }
  }
</style>
