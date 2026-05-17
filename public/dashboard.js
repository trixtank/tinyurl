(function initDashboard() {
  const tableBody = document.querySelector("#links-table-body");
  const refreshButton = document.querySelector("#refresh-button");
  const message = document.querySelector("#dashboard-message");

  function formatValue(value) {
    return value || "-";
  }

  function createButton(label, onClick) {
    const button = document.createElement("button");
    button.className = "button secondary compact";
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
  }

  function createLinkCell(url) {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    anchor.textContent = url;
    anchor.className = "table-link";
    return anchor;
  }

  function renderRows(links) {
    tableBody.innerHTML = "";

    if (!links.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 9;
      cell.className = "empty-cell";
      cell.textContent = "No short links yet.";
      row.appendChild(cell);
      tableBody.appendChild(row);
      return;
    }

    links.forEach((link) => {
      const row = document.createElement("tr");

      const shortUrlCell = document.createElement("td");
      shortUrlCell.appendChild(createLinkCell(link.shortUrl));

      const originalUrlCell = document.createElement("td");
      originalUrlCell.appendChild(createLinkCell(link.originalUrl));

      const textCells = [
        link.title,
        link.createdBy,
        link.vendorName,
        String(link.clicks),
        link.createdAt,
        link.lastClickedAt
      ].map((value) => {
        const cell = document.createElement("td");
        cell.textContent = formatValue(value);
        return cell;
      });

      const actionsCell = document.createElement("td");
      actionsCell.className = "action-cell";
      actionsCell.appendChild(createButton("Copy", async () => {
        await navigator.clipboard.writeText(link.shortUrl);
        message.textContent = "Short URL copied.";
      }));
      actionsCell.appendChild(createButton("Open", () => {
        window.open(link.originalUrl, "_blank", "noopener,noreferrer");
      }));

      row.appendChild(shortUrlCell);
      row.appendChild(originalUrlCell);
      textCells.forEach((cell) => row.appendChild(cell));
      row.appendChild(actionsCell);
      tableBody.appendChild(row);
    });
  }

  async function loadLinks() {
    refreshButton.disabled = true;
    message.textContent = "";

    try {
      const response = await fetch("/api/links");
      const links = await response.json();

      if (!response.ok) {
        throw new Error(links.error || "Unable to load links");
      }

      renderRows(links);
      message.textContent = `Loaded ${links.length} link${links.length === 1 ? "" : "s"}.`;
    } catch (error) {
      tableBody.innerHTML = "<tr><td colspan=\"9\" class=\"empty-cell\">Unable to load links.</td></tr>";
      message.textContent = error.message;
    } finally {
      refreshButton.disabled = false;
    }
  }

  refreshButton.addEventListener("click", loadLinks);
  loadLinks();
}());
