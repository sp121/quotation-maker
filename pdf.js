/* =========================================================
   Quotation PDF builder — draws a real A4 PDF with jsPDF
   (sharp text, proper page breaks, table header repeats).
   Used by index.html; also runnable in Node for testing.
   ========================================================= */
(function (root) {
  const PAGE_W = 210, PAGE_H = 297, M = 14;           // A4 in mm, side margin
  const BOTTOM = PAGE_H - 16;                          // keep clear of footer
  const GRAY = [107, 114, 128], DARK = [17, 24, 39], BODY = [31, 41, 55], LINE = [229, 231, 235];

  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const n = parseInt(m ? m[1] : '2563eb', 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function arrayBufferToBase64(buf) {
    const bytes = new Uint8Array(buf); let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  /**
   * opts: { jsPDF, q, settings, calc, money, inWords, fmtDate, fonts: {regular, bold} (base64 TTF, optional) }
   * returns the jsPDF document
   */
  function build(opts) {
    const { jsPDF, q, settings: s, calc, money, inWords, fmtDate, fonts } = opts;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });

    // --- font: Noto Sans (has ₹) or fall back to Helvetica with "Rs."
    let F = 'helvetica', unicode = false;
    if (fonts && fonts.regular && fonts.bold) {
      try {
        doc.addFileToVFS('NotoSans-Regular.ttf', fonts.regular); doc.addFont('NotoSans-Regular.ttf', 'Noto', 'normal');
        doc.addFileToVFS('NotoSans-Bold.ttf', fonts.bold); doc.addFont('NotoSans-Bold.ttf', 'Noto', 'bold');
        F = 'Noto'; unicode = true;
      } catch (e) { F = 'helvetica'; }
    }
    const T = str => {                                  // make text safe for the chosen font
      str = String(str ?? '');
      if (unicode) return str;
      return str.replace(/₹/g, 'Rs. ').replace(/−/g, '-').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x00-\xFF]/g, '');
    };
    const font = (style, size, color) => { doc.setFont(F, style); doc.setFontSize(size); doc.setTextColor(...(color || BODY)); };
    const lh = size => size * 0.3528 * 1.4;            // line height in mm for a font size in pt
    const wrap = (text, width) => doc.splitTextToSize(T(text), width);

    const accent = hexToRgb(s.color);
    const c = calc(q);
    const showTax = q.taxmode !== 'none';
    const hasDisc = q.items.some(it => parseFloat(it.disc) > 0);
    const hasHsn = q.items.some(it => String(it.hsn || '').trim());
    const n = v => { const x = parseFloat(v); return isFinite(x) ? x : 0; };

    let y = M;
    const ensure = h => { if (y + h > BOTTOM) { doc.addPage(); y = M; } };

    /* ---------------- Header ---------------- */
    const leftW = 120;                                  // room left of the QUOTATION block
    let tx = M, textW = leftW, ly = y, logoBottom = y;
    if (s.logo && /^data:image\/(png|jpe?g)/i.test(s.logo)) {
      try {
        const p = doc.getImageProperties(s.logo), r = p.width / p.height;
        let w, h;
        if (r <= 2.2) {                                 // square-ish logo: beside the text
          h = 26; w = h * r;
          if (w > 42) { w = 42; h = w / r; }
          doc.addImage(s.logo, /png/i.test(s.logo.slice(0, 20)) ? 'PNG' : 'JPEG', M, y, w, h, undefined, 'SLOW');
          tx = M + w + 5; textW = leftW - w - 5; logoBottom = y + h;
        } else {                                        // wide logo: above the text
          w = Math.min(75, 22 * r); h = w / r;
          doc.addImage(s.logo, /png/i.test(s.logo.slice(0, 20)) ? 'PNG' : 'JPEG', M, y, w, h, undefined, 'SLOW');
          ly = y + h + 3; logoBottom = ly;
        }
      } catch (e) { /* skip a broken image */ }
    }
    font('bold', 16, accent);
    const nameLines = wrap(s.name || 'Your Business Name', textW);
    doc.text(nameLines, tx, ly + 5.6);
    ly += 5.6 + (nameLines.length - 1) * lh(16) + 1.5;
    font('normal', 8.8, [75, 85, 99]);
    const companyInfo = [s.address, [s.phone, s.email].filter(Boolean).join('  |  '), s.web, s.gstin ? 'GSTIN: ' + s.gstin : ''].filter(Boolean).join('\n');
    if (companyInfo) {
      const lines = wrap(companyInfo, textW);
      doc.text(lines, tx, ly + 3.4);
      ly += 3.4 + lines.length * lh(8.8);
    }
    ly = Math.max(ly, logoBottom);

    // right side: title + meta
    let ry = y;
    font('bold', 22, DARK);
    doc.text('QUOTATION', PAGE_W - M, ry + 7.5, { align: 'right', charSpace: 0.6 });
    ry += 13;
    const meta = [['Quote #', q.no], ['Date', fmtDate(q.date)]];
    if (q.valid) meta.push(['Valid Until', fmtDate(q.valid)]);
    meta.forEach(([k, v]) => {
      font('normal', 9, GRAY); doc.text(T(k), PAGE_W - M - 34, ry, { align: 'right' });
      font(k === 'Quote #' ? 'bold' : 'normal', 9, DARK); doc.text(T(v), PAGE_W - M, ry, { align: 'right' });
      ry += lh(9) + 0.6;
    });

    y = Math.max(ly, ry) + 2;
    doc.setDrawColor(...accent); doc.setLineWidth(0.9); doc.line(M, y, PAGE_W - M, y);
    y += 7;

    /* ---------------- Client / Subject ---------------- */
    const cl = q.client;
    font('bold', 7.8, GRAY); doc.text('QUOTATION FOR', M, y, { charSpace: 0.3 });
    if (q.subject) doc.text('SUBJECT', PAGE_W - M, y, { align: 'right', charSpace: 0.3 });
    y += 5;
    let cy = y;
    font('bold', 11.5, DARK);
    const cname = wrap(cl.name || cl.company || '—', 105);
    doc.text(cname, M, cy); cy += cname.length * lh(11.5);
    const clientInfo = [cl.company && cl.name ? cl.company : '', cl.address, [cl.phone, cl.email].filter(Boolean).join('  |  '), cl.gstin ? 'GSTIN: ' + cl.gstin : ''].filter(Boolean).join('\n');
    if (clientInfo) {
      font('normal', 9, [75, 85, 99]);
      const lines = wrap(clientInfo, 105);
      doc.text(lines, M, cy); cy += lines.length * lh(9);
    }
    let sy = y;
    if (q.subject) {
      font('bold', 10, DARK);
      const lines = wrap(q.subject, 70);
      doc.text(lines, PAGE_W - M, sy, { align: 'right' }); sy += lines.length * lh(10);
    }
    y = Math.max(cy, sy) + 4;

    /* ---------------- Items table ---------------- */
    const head = ['#', 'Description'];
    if (hasHsn) head.push('HSN/SAC');
    head.push('Qty', 'Rate');
    if (hasDisc) head.push('Disc');
    if (showTax) head.push('Tax');
    head.push('Amount');

    const body = q.items.map((it, i) => {
      const row = [String(i + 1), T(it.desc || '—')];
      if (hasHsn) row.push(T(it.hsn || ''));
      row.push(T(`${n(it.qty)} ${it.unit || ''}`.trim()), T(money(n(it.rate))));
      if (hasDisc) row.push(n(it.disc) ? n(it.disc) + '%' : '-');
      if (showTax) row.push(n(it.tax) + '%');
      row.push(T(money(c.lines[i].net)));
      return row;
    });

    const columnStyles = { 0: { halign: 'center', cellWidth: 9 } };
    head.forEach((h, i) => {
      if (['Qty', 'Rate', 'Disc', 'Tax', 'Amount'].includes(h)) columnStyles[i] = { halign: 'right', cellWidth: 'wrap' };
      if (h === 'HSN/SAC') columnStyles[i] = { halign: 'center', cellWidth: 'wrap' };
      if (h === 'Description') columnStyles[i] = { cellWidth: 'auto' };
    });
    const headStyles = {};
    head.forEach((h, i) => { headStyles[i] = columnStyles[i]?.halign; });

    doc.autoTable({
      startY: y,
      head: [head],
      body,
      theme: 'plain',
      margin: { left: M, right: M, top: M, bottom: PAGE_H - BOTTOM },
      styles: { font: F, fontSize: 9, textColor: BODY, cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 }, lineColor: LINE, valign: 'top', overflow: 'linebreak' },
      headStyles: { fillColor: accent, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.8 },
      alternateRowStyles: { fillColor: [249, 250, 251] },
      bodyStyles: { lineWidth: { bottom: 0.2 } },
      columnStyles,
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      didParseCell: d => { if (d.section === 'head' && headStyles[d.column.index]) d.cell.styles.halign = headStyles[d.column.index]; },
    });
    y = doc.lastAutoTable.finalY + 6;

    /* ---------------- Totals + amount in words ---------------- */
    const totals = [['Subtotal', money(c.subtotal)]];
    if (c.disc) totals.push([`Discount${q.disctype === 'pct' ? ' (' + n(q.disc) + '%)' : ''}`, '− ' + money(c.disc)]);
    Object.entries(c.taxByRate).sort((a, b) => a[0] - b[0]).forEach(([rate, amt]) => {
      if (q.taxmode === 'intra') { totals.push([`CGST @ ${rate / 2}%`, money(amt / 2)], [`SGST @ ${rate / 2}%`, money(amt / 2)]); }
      else if (q.taxmode === 'inter') totals.push([`IGST @ ${rate}%`, money(amt)]);
      else totals.push([`Tax @ ${rate}%`, money(amt)]);
    });
    if (c.ship) totals.push(['Shipping / Other', money(c.ship)]);
    if (Math.abs(c.roundOff) >= 0.005) totals.push(['Round Off', (c.roundOff > 0 ? '+ ' : '− ') + money(Math.abs(c.roundOff))]);

    const totW = 78, totX = PAGE_W - M - totW, rowH = lh(9.2) + 0.8;
    const wordsW = totX - M - 8;
    font('bold', 9.5, DARK);
    const words = wrap(inWords(c.total), wordsW);
    const bankLines = s.bank ? (font('normal', 8.8), wrap(s.bank, wordsW)) : [];
    const leftH = 5 + words.length * lh(9.5) + (bankLines.length ? 7 + bankLines.length * lh(8.8) : 0);
    const rightH = totals.length * rowH + 10;
    ensure(Math.max(leftH, rightH));

    // left: words + bank
    let wy = y + 3;
    font('bold', 7.8, GRAY); doc.text('AMOUNT IN WORDS', M, wy, { charSpace: 0.3 }); wy += 4.6;
    font('bold', 9.5, DARK); doc.text(words, M, wy); wy += words.length * lh(9.5);
    if (bankLines.length) {
      wy += 4;
      font('bold', 7.8, GRAY); doc.text('BANK DETAILS', M, wy, { charSpace: 0.3 }); wy += 4.4;
      font('normal', 8.8, BODY); doc.text(bankLines, M, wy); wy += bankLines.length * lh(8.8);
    }

    // right: totals
    let ty = y + 3;
    totals.forEach(([k, v]) => {
      font('normal', 9.2, [55, 65, 81]); doc.text(T(k), totX + 2, ty);
      doc.text(T(v), PAGE_W - M - 2, ty, { align: 'right' });
      ty += rowH;
    });
    ty += 0.5;
    doc.setFillColor(...accent); doc.rect(totX, ty - 4.6, totW, 9, 'F');
    font('bold', 11.5, [255, 255, 255]);
    doc.text('Total', totX + 2.5, ty + 1.4);
    doc.text(T(money(c.total)), PAGE_W - M - 2.5, ty + 1.4, { align: 'right' });
    ty += 8;

    y = Math.max(wy, ty) + 4;

    /* ---------------- Notes & Terms ---------------- */
    const section = (title, text) => {
      if (!String(text || '').trim()) return;
      font('normal', 8.8, BODY);
      const lines = wrap(text, PAGE_W - 2 * M);
      ensure(10 + Math.min(lines.length, 3) * lh(8.8));   // keep heading with first lines
      font('bold', 7.8, GRAY); doc.text(title, M, y, { charSpace: 0.3 }); y += 4.6;
      font('normal', 8.8, BODY);
      lines.forEach(line => { ensure(lh(8.8)); doc.text(line, M, y); y += lh(8.8); });
      y += 4;
    };
    section('NOTES', q.notes);
    section('TERMS & CONDITIONS', q.terms);

    /* ---------------- Signature ---------------- */
    const sigW = 62, sigX = PAGE_W - M - sigW;
    let sigImgH = 0, sigImg = null;
    if (s.sign && /^data:image\/(png|jpe?g)/i.test(s.sign)) {
      try { const p = doc.getImageProperties(s.sign); sigImgH = 16; let w = sigImgH * p.width / p.height; if (w > sigW) { w = sigW; sigImgH = w * p.height / p.width; } sigImg = { w }; } catch (e) { sigImg = null; sigImgH = 0; }
    }
    const blockH = Math.max(sigImgH, 14) + 12;
    ensure(blockH + 4);
    y += 4;
    if (sigImg) doc.addImage(s.sign, /png/i.test(s.sign.slice(0, 20)) ? 'PNG' : 'JPEG', sigX + (sigW - sigImg.w) / 2, y, sigImg.w, sigImgH);
    y += Math.max(sigImgH, 14) + 2;
    doc.setDrawColor(156, 163, 175); doc.setLineWidth(0.3); doc.line(sigX, y, sigX + sigW, y);
    y += 4.5;
    font('normal', 8.8, BODY);
    const forLine = wrap('For ' + (s.name || 'Your Business'), sigW);
    doc.text(forLine, sigX + sigW / 2, y, { align: 'center' }); y += forLine.length * lh(8.8);
    font('normal', 8.4, GRAY); doc.text('Authorised Signatory', sigX + sigW / 2, y, { align: 'center' });

    /* ---------------- Footer on every page ---------------- */
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(M, PAGE_H - 11, PAGE_W - M, PAGE_H - 11);
      font('normal', 7.5, [156, 163, 175]);
      doc.text('This is a computer-generated quotation.', M, PAGE_H - 7);
      doc.text(T(`${q.no}  ·  Page ${p} of ${pages}`), PAGE_W - M, PAGE_H - 7, { align: 'right' });
    }
    return doc;
  }

  root.QuotePDF = { build, arrayBufferToBase64 };
})(typeof window !== 'undefined' ? window : globalThis);
