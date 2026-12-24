(() => {
    const $ = id => document.getElementById(id);
    const prompt = $("websitePrompt");
    const html = $("websiteHtml");
    const companionUrlInput = $("companionUrl");
    const companionTokenInput = $("companionToken");
    const generateButton = $("generateWebsiteBtn");
    let companionConnected = false;

    const year = $("year");
    if (year) year.textContent = new Date().getFullYear();

    const setStatus = (id, message, type = "") => {
        const element = $(id);
        element.textContent = message;
        element.className = ("status " + type).trim();
    };

    prompt.addEventListener("input", () => {
        $("promptCount").textContent = prompt.value.length + " / 6000";
    });

    function getCompanionBase() {
        let url;
        try { url = new URL(companionUrlInput.value.trim()); }
        catch { throw new Error("Enter a valid local Companion address."); }
        if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
            url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
            (url.port && url.port !== "4317")) {
            throw new Error("The Companion must use HTTP on this computer at port 4317.");
        }
        if (!url.port) url.port = "4317";
        return url.origin;
    }

    function getCompanionHeaders() {
        const token = companionTokenInput.value.trim();
        if (!token) throw new Error("Enter your COMPANION_TOKEN from platform/.env.");
        return { "Content-Type": "application/json", "X-Companion-Token": token };
    }

    function resetConnection() {
        companionConnected = false;
        generateButton.disabled = true;
        setStatus("websiteCompanionStatus", "Companion details changed. Connect again before generating.", "info");
    }
    companionUrlInput.addEventListener("input", resetConnection);
    companionTokenInput.addEventListener("input", resetConnection);

    $("connectWebsiteCompanionBtn").addEventListener("click", async () => {
        const button = $("connectWebsiteCompanionBtn");
        companionConnected = false;
        generateButton.disabled = true;
        button.disabled = true;
        setStatus("websiteCompanionStatus", "Checking the local Companion…", "info");
        try {
            const base = getCompanionBase();
            const health = await fetch(base + "/health");
            if (!health.ok) throw new Error("Companion did not respond. Start it with npm run companion.");
            const response = await fetch(base + "/website/connect", {
                method: "POST", headers: getCompanionHeaders(), body: "{}",
            });
            const data = await response.json().catch(() => ({ error: "The Companion returned an unreadable response." }));
            if (!response.ok) throw new Error(data.error || "Connection failed (" + response.status + ").");
            companionConnected = true;
            generateButton.disabled = false;
            setStatus("websiteCompanionStatus", data.message || "Local Website Factory connection ready.", "success");
        } catch (error) {
            setStatus("websiteCompanionStatus", error.message, "error");
        } finally { button.disabled = false; }
    });

    $("websiteExampleBtn").addEventListener("click", () => {
        prompt.value = "Build a polished, responsive website for a neighborhood bakery called Morning & Crumb. Audience: local residents and people ordering celebration cakes. Include Home, Menu, Our Story, Custom Cakes and Contact sections. Add a clear order inquiry form, opening hours, location details, product cards and mobile navigation. Visual direction: warm cream background, deep espresso text, muted sage accents, editorial typography and high-quality bakery photography.";
        prompt.dispatchEvent(new Event("input"));
        prompt.focus();
    });

    generateButton.disabled = true;
    generateButton.addEventListener("click", async () => {
        if (!companionConnected) {
            setStatus("websiteCompanionStatus", "Connect the local Companion before generating.", "error");
            return;
        }
        if (prompt.value.trim().length < 8) {
            setStatus("websiteStatus", "Describe the website in a little more detail.", "error");
            prompt.focus();
            return;
        }
        generateButton.disabled = true;
        generateButton.textContent = "Generating…";
        $("websiteResult").classList.add("hidden");
        setStatus("websiteStatus", "Sending your brief through the local Companion to n8n. This can take up to 90 seconds.", "info");
        try {
            const response = await fetch(getCompanionBase() + "/generate/website", {
                method: "POST", headers: getCompanionHeaders(),
                body: JSON.stringify({ prompt: prompt.value.trim() }),
            });
            const data = await response.json().catch(() => ({ error: "The local Companion returned an unreadable response." }));
            if (!response.ok) throw new Error(data.error || "Generation failed (" + response.status + ").");
            if (typeof data.html !== "string" || !data.html.trim()) throw new Error("The Website Factory did not return HTML.");
            html.value = data.html;
            $("downloadWebsiteBtn").disabled = false;
            $("websiteResult").classList.remove("hidden");
            $("websiteResult").textContent = data.title ? "Website generated: " + data.title + ". Review the HTML before publishing." : "Website generated. Review the HTML before publishing.";
            setStatus("websiteStatus", "Generation completed. Review the output before publishing.", "success");
        } catch (error) {
            setStatus("websiteStatus", error.message, "error");
        } finally {
            generateButton.disabled = !companionConnected;
            generateButton.textContent = "Generate website ↗";
        }
    });

    $("previewWebsiteBtn").addEventListener("click", () => {
        if (!html.value.trim()) { setStatus("previewStatus", "Generate or paste HTML before previewing.", "error"); return; }
        $("websitePreview").srcdoc = html.value;
        $("previewWrap").classList.remove("hidden");
        setStatus("previewStatus", "Preview loaded in a restricted sandbox.", "success");
    });
    $("closePreviewBtn").addEventListener("click", () => $("previewWrap").classList.add("hidden"));
    $("downloadWebsiteBtn").addEventListener("click", () => {
        if (!html.value.trim()) return;
        const url = URL.createObjectURL(new Blob([html.value], { type: "text/html;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url; link.download = "index.html"; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
    });
})();
