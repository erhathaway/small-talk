# Local extraction viewer proposal

Could a developer verify a result and find the reason for a disagreement without opening several JSON files?

Generate a local HTML file beside the [saved results](../01-design.md#3-local-output-and-replay). Show the original page on the left and its results, units and printed ranges on the right. Use only saved files so opening the viewer costs nothing and requires no database or login.

- Select a result to jump to its page and highlight the cited text when reliable coordinates exist. When only a page or fragment is known, show that level of precision.
- Expand a row to see each reader’s answer, their agreement and any independent image reading. Keep unverified fields visible.
- List unassigned pages separately so a readable value cannot appear under the wrong report.

Try sample `322000`. Selecting glucose on page 1 should distinguish the measured 70 from the 70 in the range. A developer should also be able to find the potassium reading on page 6 and see why it was withheld.
