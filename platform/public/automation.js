(() => {
    const $ = id => document.getElementById(id);
    const prompt = $('prompt'), workflowBox = $('workflowJson'), generateBtn = $('generateBtn');
    let workflow = null, manifest = null, remoteConnectionId = null, localConnected = false, workflowReviewed = false, editingLibraryId = null;
    const tokenInput = $('accessToken');
    if (tokenInput)
        tokenInput.value = sessionStorage.getItem('kontrolledAccessToken') || '';
    const instanceUrlInput = $('instanceUrl'), apiKeyInput = $('apiKey');
    if (instanceUrlInput)
        instanceUrlInput.value = sessionStorage.getItem('kontrolledN8nInstanceUrl') || '';
    generateBtn.disabled = true;
    const year = $('year');
    if (year)
        year.textContent = new Date().getFullYear();
    const pendingLibraryEdit = sessionStorage.getItem('kontrolledEditWorkflow');
    if (pendingLibraryEdit) {
        try {
            const record = JSON.parse(pendingLibraryEdit);
            if (record && record.id && record.workflow) {
                workflowBox.value = JSON.stringify(record.workflow, null, 2);
                editingLibraryId = record.id;
                $('downloadBtn').disabled = false;
                setStatus('validationStatus', 'Saved workflow loaded. Validate it before deployment or updating the library copy.', 'info');
            }
        } catch { /* Ignore invalid stale session data. */ }
        finally { sessionStorage.removeItem('kontrolledEditWorkflow'); }
    }
    const count = () => { $('promptCount').textContent = `${prompt.value.length} / 6000`; };
    prompt.addEventListener('input', count);
    count();
    function setStatus(id, message, type = '') { const el = $(id); el.textContent = message; el.className = `status ${type}`.trim(); }
    function openDeploymentTab() {
        // Open synchronously from the click gesture so popup blockers allow the tab.
        const tab = window.open('about:blank', '_blank');
        if (tab) {
            tab.opener = null;
            try {
                tab.document.title = 'Opening n8n';
                tab.document.body.textContent = 'Deployment in progress. This tab will open n8n when deployment succeeds.';
            } catch { /* The browser may restrict access to the temporary tab. */ }
        }
        return tab;
    }
    function finishDeploymentTab(tab, editorUrl, local, statusId, message) {
        let destination;
        try {
            const url = new URL(editorUrl);
            const localHosts = ['127.0.0.1', 'localhost', '[::1]'];
            if (local) {
                if (!['http:', 'https:'].includes(url.protocol) || !localHosts.includes(url.hostname) || (url.port && url.port !== '5678') || url.username || url.password || url.search || url.hash)
                    throw new Error('The local n8n editor address was not a valid loopback URL.');
            } else if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
                throw new Error('The remote n8n editor address was not a valid HTTPS URL.');
            }
            destination = url.href;
        } catch (error) {
            if (tab && !tab.closed) tab.close();
            setStatus(statusId, `Deployment succeeded, but n8n could not be opened automatically: ${error.message}`, 'success');
            return;
        }
        if (tab && !tab.closed) {
            tab.location.replace(destination);
            setStatus(statusId, message, 'success');
            return;
        }
        const el = $(statusId);
        setStatus(statusId, `${message} Your browser blocked the new tab.`, 'success');
        const link = document.createElement('a');
        link.href = destination;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Open n8n';
        link.style.marginLeft = '8px';
        el.append(document.createTextNode(' '), link);
    }
    const token = () => { const value = (tokenInput?.value || sessionStorage.getItem('kontrolledAccessToken') || '').trim(); if (value)
        sessionStorage.setItem('kontrolledAccessToken', value); return value; };
    async function api(path, body = {}, { authenticated = true } = {}) {
        const headers = { 'Content-Type': 'application/json' };
        if (authenticated) {
            const t = token();
            if (!t)
                throw new Error('Deployment access is required for this action. Open Developer access settings and enter your backend access token.');
            headers['X-Kontrolled-Token'] = t;
        }
        const response = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body) });
        const data = await response.json().catch(() => ({ error: 'The server returned an unreadable response.' }));
        if (!response.ok) {
            const details = Array.isArray(data.errors) ? data.errors.join('\n') : '';
            throw new Error([data.error, details].filter(Boolean).join('\n') || `Request failed (${response.status}).`);
        }
        return data;
    }
    function getCompanionBase() {
        let url;
        try {
            url = new URL($('companionUrl').value.trim());
        } catch {
            throw new Error('Enter a valid local Companion address.');
        }
        if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
            url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
            (url.port && url.port !== '4317')) {
            throw new Error('The Companion address must use HTTP on this computer at port 4317.');
        }
        if (!url.port) url.port = '4317';
        return url.origin;
    }
    function parseWorkflow(value) { if (typeof value === 'string')
        value = JSON.parse(value); if (value?.workflow)
        value = value.workflow; if (!value || !Array.isArray(value.nodes) || !value.connections)
        throw new Error('The response does not contain a complete n8n workflow.'); return value; }
    function renderSummary(data) {
        const el = $('generationResult');
        el.classList.remove('hidden');
        const reqs = data.requirements || [];
        const warns = data.validation?.warnings || [];
        el.innerHTML = `<h3>Workflow generated</h3><p>${escapeHtml(data.workflow.name || 'Untitled workflow')} · ${data.workflow.nodes.length} nodes · ${reqs.length} requirement checks</p><p>${escapeHtml(data.implementationSummary || 'The factory returned a workflow. Review it before deployment.')}</p>${reqs.length ? `<div>${reqs.map(r => `<span class="tag">${escapeHtml(r.description || r.id || 'Requirement')}</span>`).join('')}</div>` : ''}${warns.length ? `<p class="warn">${warns.map(escapeHtml).join('<br>')}</p>` : ''}<p class="microcopy">The factory's structural and requirement checks are not a guarantee that every third-party integration is configured or that the workflow is safe to activate.</p>`;
        const panel = $('configurationPanel'), m = manifest || {};
        panel.classList.remove('hidden');
        const creds = m.required_credentials || [], apps = m.integrations || [], triggers = m.trigger_requirements || [], userInputs = m.user_inputs || [];
        panel.innerHTML = `<h3>Setup checklist</h3><p>Kontrolled found these setup requirements in the generated workflow. Credentials are managed inside your destination n8n instance.</p><div><strong>Apps / node integrations</strong><p>${apps.length ? apps.map(x => `<span class="tag">${escapeHtml(x)}</span>`).join('') : '<span class="microcopy">No additional app integrations were identified automatically.</span>'}</p></div><div><strong>Credentials to configure in n8n</strong>${creds.length ? `<ul>${creds.map(c => `<li>${escapeHtml(c.node)} — ${escapeHtml((c.types || []).join(', '))}</li>`).join('')}</ul>` : '<p class="microcopy">No explicit credential references were found. Some nodes may still require authentication.</p>'}</div><div><strong>Trigger nodes</strong><p>${triggers.length ? triggers.map(escapeHtml).join(', ') : 'Review how this workflow starts in n8n.'}</p></div>${userInputs.length ? `<div><strong>Additional setup</strong><ul>${userInputs.map(x => `<li>${escapeHtml(typeof x === 'string' ? x : JSON.stringify(x))}</li>`).join('')}</ul></div>` : ''}`;
    }
    function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
    $('exampleBtn').addEventListener('click', () => { prompt.value = "Create a personal inbox-to-task workflow. When a new Gmail message arrives with the label 'Personal Task', create a task in Google Tasks using the email subject as the task title. Include the sender, received date and a short email summary in the task notes. Only set a due date if the email clearly states one; otherwise leave it blank. Send me a short confirmation email after the task is created. Do not reply to, archive or delete the original email. If task creation fails, notify me with the error."; count(); prompt.focus(); });
    generateBtn.addEventListener('click', async () => { if (prompt.value.trim().length < 8) {
        setStatus('generateStatus', 'Describe the automation in a little more detail.', 'error');
        prompt.focus();
        return;
    } generateBtn.disabled = true; generateBtn.textContent = 'Generating…'; setStatus('generateStatus', 'Sending your brief to the n8n AI Workflow Factory. This can take up to 90 seconds.', 'info'); $('generationResult').classList.add('hidden'); try {
        if (!localConnected)
            throw new Error('Connect the local Kontrolled Companion first. The Companion sends generation requests to n8n on this computer.');
        const companionBase = getCompanionBase().replace(/\/$/, '');
        const generationResponse = await fetch(`${companionBase}/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Companion-Token': $('companionToken').value }, body: JSON.stringify({ prompt: prompt.value.trim() }) });
        const data = await generationResponse.json().catch(() => ({ error: 'The local Companion returned an unreadable response.' }));
        if (!generationResponse.ok)
            throw new Error(data.error || `Generation failed (${generationResponse.status}).`);
        workflow = parseWorkflow(data.workflow || data);
        manifest = data.manifest || {};
        workflowReviewed = false;
        workflowBox.value = JSON.stringify(workflow, null, 2);
        $('downloadBtn').disabled = false;
        renderSummary({ ...data, workflow });
        setStatus('generateStatus', 'Generation and factory validation completed. Review the workflow below.', 'success');
        await validateCurrent(false);
    }
    catch (e) {
        setStatus('generateStatus', e.message, 'error');
    }
    finally {
        generateBtn.disabled = !localConnected;
        generateBtn.textContent = 'Generate workflow ↗';
    } });
    $('validateBtn').addEventListener('click', () => validateCurrent(true));
    async function validateCurrent(show) { try {
        workflow = parseWorkflow(workflowBox.value);
        const data = await api('/api/workflows/validate', { workflow }, { authenticated: false });
        if (!data.valid)
            throw new Error((data.errors || ['Workflow validation failed.']).join('\n'));
        workflow = data.workflow || workflow;
        $('downloadBtn').disabled = false;
        $('workflowSummary').classList.remove('hidden');
        $('workflowSummary').innerHTML = `<strong class="good">✓ Structure looks valid</strong><p>${escapeHtml(data.summary?.name || workflow.name)} · ${data.summary?.nodes ?? workflow.nodes.length} nodes</p>${(data.warnings || []).length ? `<p class="warn">${data.warnings.map(escapeHtml).join('<br>')}</p>` : '<p>No structural warnings were reported.</p>'}<p>Validation checks JSON structure and references. It does not execute the workflow or verify external credentials.</p><label style="display:flex;align-items:flex-start;gap:9px;margin-top:14px;color:#d2c7af;font-size:11px;letter-spacing:0"><input id="reviewConfirmed" type="checkbox" style="margin-top:2px" ${workflowReviewed ? 'checked' : ''}> I have reviewed this workflow and understand that required app credentials must be configured inside n8n before testing or activation.</label>`;
        $('reviewConfirmed').addEventListener('change', event => { workflowReviewed = event.target.checked; });
        setStatus('validationStatus', 'Workflow structure validated.', 'success');
        if ($('saveWorkflowBtn')) $('saveWorkflowBtn').disabled = !localConnected || !workflowReviewed;
        return true;
    }
    catch (e) {
        $('workflowSummary').classList.remove('hidden');
        const issues = String(e.message || 'Workflow validation failed.').split('\n').filter(Boolean);
        $('workflowSummary').innerHTML = `<strong style="color:var(--red)">Workflow needs fixes before deployment</strong><p>Your workflow is still in the editor. Fix these issues and validate again:</p><ol>${issues.map(issue => `<li>${escapeHtml(issue)}</li>`).join('')}</ol>`;
        workflowReviewed = false;
        setStatus('validationStatus', `${issues.length} validation issue(s) found. Review the editor for details.`, 'error');
        if (show)
            workflow = null;
        return false;
    } }
    workflowBox.addEventListener('input', () => { workflowReviewed = false; if ($('saveWorkflowBtn')) $('saveWorkflowBtn').disabled = true; });
    $('saveWorkflowBtn')?.addEventListener('click', async () => {
        try {
            if (!localConnected) throw new Error('Connect the local Companion before saving.');
            if (!workflowReviewed) throw new Error('Validate and review the workflow before saving it.');
            const w = parseWorkflow(workflowBox.value);
            const editing = Boolean(editingLibraryId);
            const response = await fetch(getCompanionBase() + (editing ? '/workflows/' + encodeURIComponent(editingLibraryId) : '/workflows'), {
                method: editing ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Companion-Token': $('companionToken').value },
                body: JSON.stringify({ workflow: w })
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || 'Could not save workflow.');
            editingLibraryId = data.workflow.id;
            setStatus('saveWorkflowStatus', (editing ? 'Updated' : 'Saved') + ' locally: ' + data.workflow.name, 'success');
        } catch (error) { setStatus('saveWorkflowStatus', error.message, 'error'); }
    });
    $('workflowFile').addEventListener('change', async (e) => { const file = e.target.files?.[0]; if (!file)
        return; try {
        workflowBox.value = await file.text();
        workflowReviewed = false;
        workflow = parseWorkflow(workflowBox.value);
        $('downloadBtn').disabled = false;
        setStatus('validationStatus', `Loaded ${file.name}. Validate it before deployment.`, 'info');
    }
    catch (err) {
        setStatus('validationStatus', err.message, 'error');
    } e.target.value = ''; });
    $('downloadBtn').addEventListener('click', () => { try {
        const w = parseWorkflow(workflowBox.value);
        download(JSON.stringify(w, null, 2), 'workflow.json', 'application/json');
    }
    catch (e) {
        setStatus('validationStatus', e.message, 'error');
    } });
    function download(content, name, type) { const url = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1500); }
    async function getValidatedWorkflow() { const ok = await validateCurrent(true); if (!ok)
        throw new Error('Fix workflow validation issues before deployment.'); if (!workflowReviewed)
        throw new Error('Review the workflow and confirm before deploying.'); return workflow; }
    instanceUrlInput.addEventListener('input', () => { sessionStorage.setItem('kontrolledN8nInstanceUrl', instanceUrlInput.value.trim()); remoteConnectionId = null; $('deployRemoteBtn').disabled = true; setStatus('remoteStatus', 'Instance URL changed. Test the connection again before deploying.', 'info'); });
    apiKeyInput.addEventListener('input', () => { remoteConnectionId = null; $('deployRemoteBtn').disabled = true; setStatus('remoteStatus', 'API key changed. Test the connection again before deploying.', 'info'); });
    $('connectRemoteBtn').addEventListener('click', async () => { remoteConnectionId = null; $('deployRemoteBtn').disabled = true; setStatus('remoteStatus', 'Testing connection…', 'info'); try {
        const instanceUrl = instanceUrlInput.value.trim(), apiKey = apiKeyInput.value;
        const data = await api('/api/connections/test', { instanceUrl, apiKey });
        if (instanceUrlInput.value.trim() !== instanceUrl || apiKeyInput.value !== apiKey)
            throw new Error('Connection details changed while testing. Test the updated details again.');
        remoteConnectionId = data.connectionId;
        setStatus('remoteStatus', `Connected successfully. n8n API responded. ${data.note || ''}`, 'success');
        $('deployRemoteBtn').disabled = false;
    }
    catch (e) {
        setStatus('remoteStatus', e.message, 'error');
    } });
    $('deployRemoteBtn').addEventListener('click', async () => {
        const tab = openDeploymentTab();
        $('deployRemoteBtn').disabled = true;
        try {
            const w = await getValidatedWorkflow();
            setStatus('remoteStatus', 'Installing workflow…', 'info');
            const data = await api('/api/deploy/remote', { connectionId: remoteConnectionId, workflow: w });
            finishDeploymentTab(tab, data.editorUrl, false, 'remoteStatus', `${data.message} Workflow ID: ${data.workflowId || 'created'}`);
        } catch (e) {
            if (tab && !tab.closed) tab.close();
            setStatus('remoteStatus', e.message, 'error');
        } finally {
            $('deployRemoteBtn').disabled = !remoteConnectionId;
        }
    });
    const resetLocalConnection = () => {
        localConnected = false;
        if ($('saveWorkflowBtn')) $('saveWorkflowBtn').disabled = true;
        generateBtn.disabled = true;
        $('deployLocalBtn').disabled = true;
        setStatus('localStatus', 'Companion details changed. Reconnect before generating or deploying.', 'info');
    };
    $('companionUrl').addEventListener('input', resetLocalConnection);
    $('companionToken').addEventListener('input', resetLocalConnection);
    $('connectLocalBtn').addEventListener('click', async () => { localConnected = false; generateBtn.disabled = true; $('deployLocalBtn').disabled = true; setStatus('localStatus', 'Checking the local companion…', 'info'); try {
        const base = getCompanionBase().replace(/\/$/, '');
        const health = await fetch(`${base}/health`);
        if (!health.ok)
            throw new Error('Companion did not respond. Start the Kontrolled Companion first.');
        const response = await fetch(`${base}/connect`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Companion-Token': $('companionToken').value }, body: '{}' });
        const data = await response.json();
        if (!response.ok)
            throw new Error(data.error || 'Local connection failed.');
        localConnected = true;
        generateBtn.disabled = false;
        if ($('saveWorkflowBtn')) $('saveWorkflowBtn').disabled = !workflowReviewed;
        setStatus('localStatus', `Local n8n connected. ${data.message || ''}`, 'success');
        $('deployLocalBtn').disabled = false;
    }
    catch (e) {
        generateBtn.disabled = true;
        setStatus('localStatus', `${e.message} See the local setup guide if this is your first time.`, 'error');
    } });
    $('deployLocalBtn').addEventListener('click', async () => {
        const tab = openDeploymentTab();
        $('deployLocalBtn').disabled = true;
        try {
            const w = await getValidatedWorkflow();
            setStatus('localStatus', 'Installing workflow locally…', 'info');
            const base = getCompanionBase().replace(/\/$/, '');
            const response = await fetch(`${base}/deploy`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Companion-Token': $('companionToken').value }, body: JSON.stringify({ workflow: w }) });
            const data = await response.json();
            if (!response.ok)
                throw new Error(data.error || 'Local deployment failed.');
            finishDeploymentTab(tab, data.editorUrl, true, 'localStatus', `${data.message} Workflow ID: ${data.workflowId || 'created'}`);
        } catch (e) {
            if (tab && !tab.closed) tab.close();
            setStatus('localStatus', e.message, 'error');
        } finally {
            $('deployLocalBtn').disabled = !localConnected;
        }
    });
})();
