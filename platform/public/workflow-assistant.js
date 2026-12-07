(() => {
    const $ = id => document.getElementById(id);
    const prompt = $("prompt");
    const templateSelect = $("templateSelect");
    const workflowBox = $("workflowJson");
    const assistant = $("workflowAssistant");

    const starters = {
        lead: "When a new lead submits my website contact form, validate that their name and email are present, add the lead to a Google Sheets spreadsheet, send me an email notification, and send the lead a confirmation email. If a step fails, record the error and notify me.",
        support: "When a new customer support request arrives by email, classify its topic and urgency, create a support ticket with the customer's details, and notify the right team. If the request is urgent, flag it for a human to review. Do not send an automatic resolution to the customer.",
        report: "Every weekday morning, collect the previous day's sales and new lead totals from the connected sources, calculate a short summary, and email it to me. Include the reporting date and clearly flag any source that could not be reached.",
        content: "When a new content draft is added to the review spreadsheet, notify the reviewer with a link and status. When the reviewer marks it approved, move it to the approved queue and notify the content team. Never publish a draft automatically.",
        invoice: "When a new invoice record is added, check that the invoice number, due date and amount are present, add it to the tracking sheet, and notify me before its due date. Flag missing information for manual review and never initiate a payment."
    };

    templateSelect?.addEventListener("change", () => {
        const value = starters[templateSelect.value];
        if (!value || !prompt) return;
        prompt.value = value;
        prompt.dispatchEvent(new Event("input", { bubbles: true }));
        prompt.focus();
    });

    const credentialNames = {
        googleSheetsOAuth2Api: "Google Sheets OAuth2",
        gmailOAuth2: "Gmail OAuth2",
        slackApi: "Slack API",
        telegramApi: "Telegram API",
        notionApi: "Notion API",
        airtableTokenApi: "Airtable token",
        hubspotOAuth2Api: "HubSpot OAuth2",
        discordBotApi: "Discord bot",
        googleDriveOAuth2Api: "Google Drive OAuth2",
        googleCalendarOAuth2Api: "Google Calendar OAuth2",
        httpHeaderAuth: "HTTP Header Auth",
        httpQueryAuth: "HTTP Query Auth",
        oAuth2Api: "OAuth2"
    };
    const integrations = {
        googleSheets: "Google Sheets",
        googleSheetsTrigger: "Google Sheets",
        gmail: "Gmail",
        gmailTrigger: "Gmail",
        slack: "Slack",
        slackTrigger: "Slack",
        telegram: "Telegram",
        telegramTrigger: "Telegram",
        notion: "Notion",
        airtable: "Airtable",
        hubspot: "HubSpot",
        discord: "Discord",
        googleDrive: "Google Drive",
        googleCalendar: "Google Calendar",
        microsoftOutlook: "Microsoft Outlook",
        shopify: "Shopify",
        stripe: "Stripe"
    };

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[char]);
    }

    function inspectWorkflow() {
        if (!workflowBox || !assistant) return;
        let workflow;
        try {
            workflow = JSON.parse(workflowBox.value);
            if (workflow?.workflow) workflow = workflow.workflow;
        } catch {
            assistant.classList.add("hidden");
            return;
        }
        if (!workflow || !Array.isArray(workflow.nodes)) {
            assistant.classList.add("hidden");
            return;
        }

        const credentialRefs = [];
        const credentialChecks = [];
        const triggers = [];
        for (const node of workflow.nodes) {
            if (!node || typeof node !== "object") continue;
            const type = String(node.type || "").split(".").pop();
            const service = integrations[type] || null;
            const credentialTypes = Object.keys(node.credentials || {});
            if (credentialTypes.length) {
                credentialRefs.push({
                    node: node.name || "Unnamed node",
                    types: credentialTypes.map(typeName => credentialNames[typeName] || typeName)
                });
            } else if (service) {
                credentialChecks.push({
                    node: node.name || "Unnamed node",
                    service
                });
            }
            const lowerType = String(node.type || "").toLowerCase();
            if (/trigger/i.test(lowerType) || lowerType.endsWith(".webhook") || lowerType.endsWith(".manualtrigger")) {
                triggers.push({ name: node.name || "Trigger", type: lowerType });
            }
        }

        const credentialMarkup = credentialRefs.length
            ? "<ul>" + credentialRefs.map(item => "<li><strong>" + escapeHtml(item.node) + "</strong> — " + item.types.map(escapeHtml).join(", ") + "</li>").join("") + "</ul><p class=\"microcopy\">These are credential references in the workflow export. In n8n, select or create the matching credentials and confirm they work.</p>"
            : "<p>No explicit credential references were found in the workflow JSON.</p>";
        const checksMarkup = credentialChecks.length
            ? "<p>These app nodes commonly need authentication. Check their Credentials section in n8n:</p><ul>" + credentialChecks.map(item => "<li><strong>" + escapeHtml(item.node) + "</strong> — " + escapeHtml(item.service) + " (verify credentials)</li>").join("") + "</ul>"
            : "<p>No additional app nodes were flagged by the built-in check.</p>";
        const trigger = triggers.find(item => item.type.endsWith(".manualtrigger"))
            ? "Open the workflow in n8n and choose Execute Workflow. Use sample data and inspect the output of each node."
            : triggers.find(item => item.type.endsWith(".webhook"))
                ? "Open the Webhook node in n8n, choose Listen for test event, and send sample data to its Test URL. Do not use the production URL until you are ready."
                : triggers.some(item => item.type.includes("schedule"))
                    ? "Use Execute Workflow in the n8n editor for a controlled test. Check the schedule and timezone before activating the workflow."
                    : triggers.length
                        ? "Connect the trigger's credentials, create a safe test event in the source app, then inspect each node's output in n8n."
                        : "No recognizable trigger was detected. Confirm how the workflow should start, then test it in the n8n editor.";

        assistant.innerHTML = "<h3>Setup assistant</h3>" +
            "<p>Kontrolled can inspect the workflow JSON, but it cannot verify whether a third-party account is connected or whether a credential is valid.</p>" +
            "<div><strong>Credential references found</strong>" + credentialMarkup + "</div>" +
            "<div><strong>App nodes to double-check</strong>" + checksMarkup + "</div>" +
            "<div><strong>Configure credentials safely</strong><ol><li>Open the workflow in your n8n editor.</li><li>Open each listed node and select or create its credential in n8n.</li><li>Save credentials in n8n only. Do not paste app passwords or API keys into Kontrolled.</li></ol></div>" +
            "<div class=\"divider-line\"></div><h3>Test this workflow in n8n</h3>" +
            "<p>" + escapeHtml(trigger) + "</p>" +
            "<p class=\"microcopy\">Use sample or test data first. Inspect node outputs and error paths. Kontrolled does not auto-execute workflows because a test run can send messages or change data in connected services. Workflows are deployed inactive; you control activation.</p>";
        assistant.classList.remove("hidden");
    }

    workflowBox?.addEventListener("input", inspectWorkflow);
    const validationStatus = $("validationStatus");
    if (validationStatus && typeof MutationObserver !== "undefined") {
        new MutationObserver(inspectWorkflow).observe(validationStatus, {
            childList: true,
            characterData: true,
            subtree: true
        });
    }

    const helpByStatus = {
        generateStatus: {
            companion: "Start the Kontrolled Companion, then reconnect it. The Companion pairing token is separate from the backend access token.",
            token: "Check that the Companion token in the browser matches COMPANION_TOKEN in your local .env. Do not share either token.",
            origin: "Add the exact dashboard origin (scheme and host) to KONTROLLED_APP_ORIGINS in the local .env, then restart the Companion.",
            webhook: "Check GENERATOR_WEBHOOK_URL, confirm it is the n8n Production URL, and make sure the AI Workflow Factory is active.",
            timeout: "Open n8n Executions and check whether the factory is still running or failed. You can retry after reviewing the execution.",
            fallback: "Check the Companion terminal and the latest n8n execution for the underlying error."
        },
        localStatus: {
            token: "Check COMPANION_TOKEN in the local .env and enter the matching pairing token. Restart the Companion after changing .env.",
            fallback: "Confirm Docker and n8n are running at localhost:5678, LOCAL_N8N_API_KEY is set, and the Companion is running."
        },
        remoteStatus: {
            token: "Re-enter the Kontrolled backend access token in Developer access settings. The n8n API key is a separate credential.",
            fallback: "Check the HTTPS n8n instance URL and API key, then run Test connection again."
        },
        validationStatus: {
            fallback: "Read the validation messages above the workflow editor, correct the listed structure or connection issues, then validate again."
        }
    };

    function helpFor(id, message) {
        const lower = message.toLowerCase();
        const rules = helpByStatus[id] || {};
        if (/403|origin is not allowed/.test(lower)) return rules.origin || "The browser origin is not allowed. Check the Companion's allowed-origin configuration.";
        if (/n8n.{0,30}401|401.{0,30}n8n|api key.{0,30}(invalid|incorrect|unauthorized)/.test(lower)) return "The n8n instance rejected its API key. Recheck the key in the n8n instance settings, update it in Kontrolled and test the connection again.";
        if (/401|token missing|token is missing|incorrect|unauthorized/.test(lower)) return rules.token || "Authentication failed. Check the relevant token or API key and reconnect.";
        if (/webhook|production url|could not reach|http 404|not configured/.test(lower)) return rules.webhook || "Check that the correct n8n webhook is configured and active.";
        if (/90 seconds|timeout|timed out/.test(lower)) return rules.timeout || "Check the n8n execution log and try again after resolving the timeout.";
        if (/invalid json|non-json|unreadable response/.test(lower)) return "Check the n8n Respond to Webhook node and make sure it returns the response format Kontrolled expects.";
        if (/credential|authentication/.test(lower)) return "Configure or reconnect the required app credential inside n8n. Keep third-party secrets out of Kontrolled.";
        return rules.fallback || "";
    }

    for (const id of Object.keys(helpByStatus)) {
        const status = $(id);
        if (!status || typeof MutationObserver === "undefined") continue;
        const help = document.createElement("p");
        help.className = "microcopy";
        help.hidden = true;
        help.setAttribute("role", "note");
        status.insertAdjacentElement("afterend", help);
        const updateHelp = () => {
            const isError = status.classList.contains("error");
            const message = status.textContent || "";
            const suggestion = isError ? helpFor(id, message) : "";
            help.textContent = suggestion ? "Try this: " + suggestion : "";
            help.hidden = !suggestion;
        };
        new MutationObserver(updateHelp).observe(status, {
            attributes: true,
            attributeFilter: ["class"],
            childList: true,
            characterData: true,
            subtree: true
        });
        updateHelp();
    }

    inspectWorkflow();
})();
