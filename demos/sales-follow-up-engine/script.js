const form = document.querySelector("#followupForm");
const output = document.querySelector("#draftOutput");
const status = document.querySelector("#outputStatus");
const copyButton = document.querySelector("#copyButton");

function createDraft(name, business, need, tone) {
  const opening = tone === "friendly" ? `Hi ${name},\n\nThanks for reaching out to ${business}.`
    : tone === "concise" ? `Hi ${name},\n\nThanks for your interest in ${business}.`
    : `Hello ${name},\n\nThank you for contacting ${business}.`;
  const context = tone === "concise"
    ? `You mentioned that you're looking for ${need}. I'd be happy to discuss a suitable next step.`
    : `I understand you're looking for ${need}. It would be useful to learn a little more about your current process and what a successful outcome would look like.`;
  const close = tone === "friendly"
    ? "Would you be available for a quick chat this week?\n\nBest,"
    : tone === "concise"
      ? "Would a short call this week work?\n\nRegards,"
      : "Would you be available for a brief conversation this week so we can understand your requirements and discuss the next steps?\n\nKind regards,";
  return `${opening}\n\n${context}\n\n${close}\nKontrolled Team`;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.querySelector("#leadName").value.trim();
  const business = document.querySelector("#businessName").value.trim();
  const need = document.querySelector("#leadNeed").value.trim();
  const tone = document.querySelector("#messageTone").value;
  if (!name || !business || !need) return;
  output.textContent = createDraft(name, business, need, tone);
  status.textContent = "Sample generated locally · Review before use";
  copyButton.disabled = false;
});

copyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(output.textContent);
    status.textContent = "Draft copied to clipboard";
  } catch {
    status.textContent = "Clipboard access unavailable in this browser";
  }
});