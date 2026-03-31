let userData = JSON.parse(localStorage.getItem('billpro_user')) || null;
let invoices = [];

window.onload = () => { if (userData) checkAuth(); };

// --- Navigation ---
function showPage(pageId, btn) {
    document.querySelectorAll('.page-section').forEach(sec => sec.classList.remove('active'));
    document.getElementById('page-' + pageId).classList.add('active');
    if (btn) {
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('nav-active'));
        btn.classList.add('nav-active');
    }
    if (pageId === 'clients') renderClients();
}

// --- Auth System ---
function handleAuth() {
    const bizName = document.getElementById('userBusinessName').value.trim();
    const secretCode = document.getElementById('userSecretCode').value;
    if(!bizName || !secretCode) return alert("Remplissez vos accès !");

    const hashedInput = btoa(secretCode);
    const configKey = `config_${bizName.toLowerCase()}`;
    const existingConfig = JSON.parse(localStorage.getItem(configKey));

    if (existingConfig && existingConfig.secretKey !== hashedInput) {
        document.getElementById('auth-error').classList.remove('hidden'); return;
    }

    const ice = document.getElementById('userICE').value;
    const logoFile = document.getElementById('userLogo').files[0];

    const finish = (logoBase64 = null) => {
        userData = existingConfig || { businessName: bizName, ice: ice || "---", logo: logoBase64, secretKey: hashedInput };
        localStorage.setItem(configKey, JSON.stringify(userData));
        localStorage.setItem('billpro_user', JSON.stringify(userData));
        checkAuth();
    };

    if (logoFile) {
        const reader = new FileReader();
        reader.onloadend = () => finish(reader.result);
        reader.readAsDataURL(logoFile);
    } else finish();
}

function checkAuth() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('sidebar-company-name').innerText = userData.businessName;
    const vaultKey = `vault_${userData.businessName.toLowerCase()}_${userData.secretKey}`;
    invoices = JSON.parse(localStorage.getItem(vaultKey)) || [];
    renderInvoices();
}

// --- Invoices ---
function saveInvoice() {
    const client = document.getElementById('clientName').value;
    const phone = document.getElementById('clientPhone').value;
    const amountHT = parseFloat(document.getElementById('amountHT').value) || 0;
    const dueDate = document.getElementById('dueDate').value;
    const status = document.getElementById('status').value;

    if (!client || !phone || !dueDate || amountHT <= 0) return alert("Champs obligatoires !");

    invoices.push({
        id: "FAC-" + Math.floor(1000 + Math.random() * 9000),
        client, phone, amountHT, dueDate, status,
        ttc: amountHT * 1.20, tva: amountHT * 0.20,
        date: new Date().toLocaleDateString('fr-FR')
    });
    saveAndRefresh(); toggleModal();
}

function renderInvoices() {
    const list = document.getElementById('invoiceList');
    list.innerHTML = '';
    const today = new Date();
    let ca = 0, pending = 0, paid = 0;

    invoices.forEach(inv => {
        ca += inv.ttc; inv.status === 'Payé' ? paid += inv.ttc : pending += inv.ttc;
        const due = new Date(inv.dueDate);
        const diffDays = Math.ceil((today - due) / (1000 * 60 * 60 * 24));

        list.innerHTML += `
            <tr class="hover:bg-slate-50 transition border-b border-slate-50 group">
                <td class="p-6 font-black text-indigo-600 italic text-sm tracking-tighter">${inv.id}</td>
                <td class="p-6">
                    <div class="text-sm font-bold text-slate-800">${inv.client}</div>
                    <div class="text-[10px] text-emerald-500 font-black italic">${inv.phone}</div>
                </td>
                <td class="p-6 font-black text-sm text-slate-900">${inv.ttc.toLocaleString()} MAD</td>
                <td class="p-6">
                    <span class="px-3 py-1 rounded-full text-[9px] font-black uppercase ${inv.status === 'Payé' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}">${inv.status}</span>
                    ${inv.status === 'En attente' && diffDays > 0 ? `<br><span class="text-[10px] text-red-500 font-bold italic">Retard ${diffDays}j</span>` : ''}
                </td>
                <td class="p-6 text-right flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all">
                    <button onclick="sendRelance('${inv.id}', ${diffDays})" class="p-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-600 hover:text-white transition" title="WhatsApp">💬</button>
                    <button onclick="generatePDF('${inv.id}')" class="p-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-600 hover:text-white transition" title="Télécharger PDF">📥</button>
                    <button onclick="deleteInvoice('${inv.id}')" class="p-2 bg-red-50 text-red-500 rounded-lg hover:bg-red-600 hover:text-white transition" title="Supprimer">🗑️</button>
                </td>
            </tr>`;
    });
    document.getElementById('totalCA').innerText = ca.toLocaleString() + " MAD";
    document.getElementById('totalPending').innerText = pending.toLocaleString() + " MAD";
    document.getElementById('totalPaid').innerText = paid.toLocaleString() + " MAD";
}

// --- WhatsApp Logic ---
function sendRelance(id, delay) {
    const inv = invoices.find(i => i.id === id);
    let cleanPhone = inv.phone.replace(/\s+/g, '');
    if (cleanPhone.startsWith('0')) cleanPhone = '212' + cleanPhone.substring(1);
    
    let msg = `Bonjour ${inv.client}, c'est ${userData.businessName}. `;
    msg += `Relance facture ${inv.id} (${inv.ttc.toLocaleString()} MAD). `;
    msg += (inv.status === 'En attente' && delay > 0) ? `Retard constaté de ${delay}j.` : `Échéance le ${inv.dueDate}.`;
    
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
}

// --- Clients & Edit ---
function renderClients() {
    const grid = document.getElementById('clientGrid');
    grid.innerHTML = '';
    const clients = {};
    invoices.forEach(inv => {
        if (!clients[inv.client]) clients[inv.client] = { phone: inv.phone, total: 0 };
        clients[inv.client].total += inv.ttc;
    });

    Object.keys(clients).forEach(name => {
        const c = clients[name];
        grid.innerHTML += `
            <div class="bg-white p-8 rounded-[2.5rem] border border-slate-100 relative group transition-all hover:shadow-xl">
                <button onclick="openEditClient('${name}', '${c.phone}')" class="absolute top-6 right-6 opacity-0 group-hover:opacity-100 bg-indigo-600 text-white text-[10px] px-3 py-1 rounded-full font-black">MODIFIER</button>
                <div class="w-12 h-12 bg-indigo-600 text-white rounded-2xl flex items-center justify-center font-black italic mb-4 shadow-lg shadow-indigo-100">${name[0]}</div>
                <h4 class="text-xl font-black italic mb-1 uppercase">${name}</h4>
                <p class="text-[10px] text-emerald-500 font-bold tracking-widest mb-6">${c.phone}</p>
                <div class="pt-4 border-t border-slate-50 flex justify-between items-center">
                    <span class="text-[10px] font-black text-slate-400 uppercase">Total CA</span>
                    <span class="font-black text-indigo-600 italic">${c.total.toLocaleString()} MAD</span>
                </div>
            </div>`;
    });
}

function openEditClient(name, phone) {
    document.getElementById('oldClientName').value = name;
    document.getElementById('editClientName').value = name;
    document.getElementById('editClientPhone').value = phone;
    toggleEditClientModal();
}

function updateClientData() {
    const oldName = document.getElementById('oldClientName').value;
    const newName = document.getElementById('editClientName').value;
    const newPhone = document.getElementById('editClientPhone').value;
    
    invoices = invoices.map(inv => {
        if (inv.client === oldName) return { ...inv, client: newName, phone: newPhone };
        return inv;
    });
    saveAndRefresh(); renderClients(); toggleEditClientModal();
}

// --- PDF Engine (Professional Design) ---
function generatePDF(id) {
    const inv = invoices.find(i => i.id === id);
    const template = `
    <div style="padding: 40px; font-family: 'Helvetica', sans-serif; color: #1e293b; background: white;">
        <div style="display: flex; justify-content: space-between; border-bottom: 5px solid #4f46e5; padding-bottom: 20px;">
            <div>
                <h1 style="color: #4f46e5; margin: 0; font-size: 32px; font-weight: 800;">FACTURE</h1>
                <p style="margin: 5px 0; font-size: 14px; color: #64748b;">Réf: <b>${inv.id}</b> | Date: ${inv.date}</p>
                <p style="margin: 0; font-size: 14px; color: #64748b;">Échéance: <b>${inv.dueDate}</b></p>
            </div>
            <div style="text-align: right;">
                <h2 style="margin: 0; text-transform: uppercase; font-size: 20px; font-weight: 800;">${userData.businessName}</h2>
                <p style="font-size: 11px; color: #64748b; margin-top: 5px;">ICE: ${userData.ice}</p>
            </div>
        </div>
        <div style="margin: 50px 0;">
            <p style="font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase;">Client:</p>
            <h3 style="margin: 0; font-size: 22px; font-weight: 800; color: #0f172a; text-transform: uppercase;">${inv.client}</h3>
            <p style="font-size: 13px; color: #64748b;">Tél: ${inv.phone}</p>
        </div>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 40px;">
            <thead style="background: #f8fafc;">
                <tr>
                    <th style="padding: 15px; text-align: left; border-bottom: 2px solid #e2e8f0; font-size: 12px; text-transform: uppercase;">Désignation</th>
                    <th style="padding: 15px; text-align: right; border-bottom: 2px solid #e2e8f0; font-size: 12px; text-transform: uppercase;">Montant HT</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td style="padding: 20px; border-bottom: 1px solid #e2e8f0; font-size: 14px; font-weight: 600;">Vente commerciale / Prestations de service</td>
                    <td style="padding: 20px; text-align: right; border-bottom: 1px solid #e2e8f0; font-size: 14px; font-weight: 800;">${inv.amountHT.toLocaleString()} MAD</td>
                </tr>
            </tbody>
        </table>
        <div style="margin-left: auto; width: 280px; background: #f8fafc; padding: 25px; border-radius: 15px; border: 1px solid #e2e8f0;">
            <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 10px;"><span>Total HT:</span> <span>${inv.amountHT.toLocaleString()} MAD</span></div>
            <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 15px; color: #64748b;"><span>TVA (20%):</span> <span>${inv.tva.toLocaleString()} MAD</span></div>
            <div style="display: flex; justify-content: space-between; font-weight: 900; font-size: 20px; color: #4f46e5; border-top: 3px solid #4f46e5; padding-top: 15px;"><span>TOTAL TTC:</span> <span>${inv.ttc.toLocaleString()} MAD</span></div>
        </div>
        <div style="margin-top: 100px; display: flex; justify-content: space-between; align-items: flex-end;">
            <div style="text-align: center; width: 220px; border-top: 1px solid #e2e8f0; padding-top: 10px; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase;">Signature Client</div>
            <div style="text-align: center; width: 220px;">
                <p style="font-size: 12px; font-weight: 800; color: #4f46e5; border-bottom: 2px solid #4f46e5; padding-bottom: 5px; margin-bottom: 15px;">Cachet & Signature</p>
                ${userData.logo ? `<img src="${userData.logo}" style="width: 120px; height: 120px; object-fit: contain;">` : `<div style="width: 100px; height: 100px; border: 2px dashed #cbd5e1; border-radius: 50%; margin: 0 auto;"></div>`}
            </div>
        </div>
    </div>`;
    html2pdf().from(template).set({ margin: 0, filename: `Facture_${inv.id}.pdf`, html2canvas: { scale: 3 }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' } }).save();
}

// --- Helpers ---
function saveAndRefresh() { localStorage.setItem(`vault_${userData.businessName.toLowerCase()}_${userData.secretKey}`, JSON.stringify(invoices)); renderInvoices(); }
function logout() { localStorage.removeItem('billpro_user'); location.reload(); }
function toggleModal() { document.getElementById('modal').classList.toggle('hidden'); }
function toggleEditClientModal() { document.getElementById('modal-edit-client').classList.toggle('hidden'); }
function deleteInvoice(id) { if(confirm("Supprimer?")) { invoices = invoices.filter(i => i.id !== id); saveAndRefresh(); } }