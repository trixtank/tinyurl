(function initEmbedPage() {
  const form = document.querySelector("#embed-form");
  const message = document.querySelector("#embed-message");
  const result = document.querySelector("#embed-result");
  const shortUrlLink = document.querySelector("#embed-short-url");
  const copyButton = document.querySelector("#embed-copy-button");
  const params = new URLSearchParams(window.location.search);
  let generatedShortUrl = "";

  const fieldMap = {
    url: "#embed-originalUrl",
    title: "#embed-title",
    createdBy: "#embed-createdBy",
    vendorName: "#embed-vendorName"
  };

  Object.entries(fieldMap).forEach(([paramName, selector]) => {
    const field = document.querySelector(selector);
    const value = params.get(paramName);

    if (field && value) {
      field.value = value;
    }
  });

  async function copyShortUrl() {
    if (!generatedShortUrl) {
      return;
    }

    await navigator.clipboard.writeText(generatedShortUrl);
    copyButton.textContent = "Copied";
    setTimeout(() => {
      copyButton.textContent = "Copy";
    }, 1400);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const submitButton = form.querySelector("button[type='submit']");
    const formData = new FormData(form);
    const payload = {
      originalUrl: formData.get("originalUrl").trim(),
      title: formData.get("title").trim(),
      createdBy: formData.get("createdBy").trim(),
      vendorName: formData.get("vendorName").trim()
    };

    message.textContent = "";
    submitButton.disabled = true;
    submitButton.textContent = "Generating...";

    try {
      const response = await fetch("/api/shorten", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to create short link");
      }

      generatedShortUrl = data.shortUrl;
      shortUrlLink.href = data.shortUrl;
      shortUrlLink.textContent = data.shortUrl;
      result.classList.remove("hidden");
      message.textContent = "Short link ready.";

      window.parent.postMessage({
        type: "vendor-short-link-created",
        payload: data
      }, "*");
    } catch (error) {
      message.textContent = error.message;
      result.classList.add("hidden");
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Generate";
    }
  });

  copyButton.addEventListener("click", copyShortUrl);
}());
