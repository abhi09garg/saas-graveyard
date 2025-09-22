// public/app.js
let lastAnalysis = null;

async function uploadFile(file) {
  const fd = new FormData();
  fd.append('file', file);
  const r = await fetch('/upload-csv', { method: 'POST', body: fd });
  if (!r.ok) {
    const body = await r.json().catch(()=>({ error: 'Upload failed' }));
    throw new Error(body.error || 'Upload failed');
  }
  return r.json();
}

document.getElementById('upload').addEventListener('click', async () => {
  const f = document.getElementById('file').files[0];
  if (!f) return alert('please choose a csv');
  const resultEl = document.getElementById('result');
  resultEl.innerText = 'Analyzing...';
  try {
    const res = await uploadFile(f);
    lastAnalysis = res;
    renderResult(res);
    document.getElementById('downloadPdf').style.display = 'inline-block';
  } catch (e) {
    document.getElementById('result').innerText = 'Error: ' + e.message;
  }
});

document.getElementById('downloadPdf').addEventListener('click', async () => {
  if (!lastAnalysis) return alert('Please run an analysis first.');
  // ask for company name
  const defaultName = lastAnalysis.companyName || '';
  const companyName = prompt('Company name for the report (used in PDF title)', defaultName) || defaultName || 'Company';
  lastAnalysis.companyName = companyName;
  try {
    await generatePdfFromAnalysis(lastAnalysis);
  } catch (e) {
    alert('PDF generation failed: ' + e.message);
  }
});

async function generatePdfFromAnalysis(data) {
  const r = await fetch('/generate-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!r.ok) {
    const body = await r.json().catch(()=>({ error: 'Server error' }));
    throw new Error(body.error || 'PDF generation failed');
  }
  const blob = await r.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const filename = `${(data.companyName || 'audit').replace(/\s+/g,'_')}_saas_audit.pdf`;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

function renderResult(res) {
  if (!res || !res.report) return document.getElementById('result').innerText = JSON.stringify(res);
  const container = document.getElementById('result');
  container.innerHTML = `
    <h3>Summary</h3>
    <p>Total monthly spend: $${res.totalMonthly.toFixed(2)}</p>
    <p>Potential monthly savings: $${res.potentialSavings.toFixed(2)}</p>
    <h3>Details</h3>`;

  const table = document.createElement('table');
  const thead = document.createElement('thead');
  thead.innerHTML = '<tr><th>Vendor</th><th>Cost/month</th><th>Active users</th><th>Last login</th><th>Candidate</th><th>Reason</th></tr>';
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  res.report.forEach(r => {
    const tr = document.createElement('tr');
    if (r.candidate_for_cut) tr.classList.add('candidate');
    tr.innerHTML = `<td>${escapeHtml(r.vendor)}</td><td>$${Number(r.cost_per_month).toFixed(2)}</td><td>${r.active_users}</td><td>${escapeHtml(r.last_login_date)}</td><td>${r.candidate_for_cut ? 'YES' : 'NO'}</td><td>${escapeHtml(r.reason)}</td>`;
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  container.appendChild(table);
}

function escapeHtml(s) {
  if (!s && s !== 0) return '';
  return String(s).replace(/[&<>"'`=\/]/g, function (c) {
    return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','/':'&#x2F;','`':'&#x60;','=':'&#x3D;'})[c];
  });
}
