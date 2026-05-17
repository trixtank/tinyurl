(function initHomePage() {
  const form = document.querySelector("#shorten-form");
  const message = document.querySelector("#form-message");
  const result = document.querySelector("#result");
  const shortUrlLink = document.querySelector("#short-url");
  const copyButton = document.querySelector("#copy-button");
  let generatedShortUrl = "";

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
      message.textContent = "Short link created.";
    } catch (error) {
      message.textContent = error.message;
      result.classList.add("hidden");
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Generate Short Link";
    }
  });

  copyButton.addEventListener("click", copyShortUrl);
}());
