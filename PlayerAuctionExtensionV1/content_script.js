// =========================================================================
// PlayerAuctions Extension V1 - Persistent Content Script
// Tự động lưu trạng thái vào chrome.storage.local để KHÔNG BỊ DỪNG khi
// PlayerAuctions reload trang lúc bấm "CREATE NEW OFFER" giữa các account!
// =========================================================================

(function initPlayerAuctionsContentScript() {
  // Chỉ chạy trong top frame (tránh chạy trong iframe TinyMCE hoặc GTM)
  if (window.top !== window.self) return;

  // Tránh khởi tạo trùng lặp trên cùng 1 trang
  if (window.__PA_CONTENT_SCRIPT_LOADED__) return;
  window.__PA_CONTENT_SCRIPT_LOADED__ = true;

  const STORAGE_KEY = "paAutomationState";
  const STALE_TIMEOUT_MS = 15 * 60 * 1000; // 15 phút: tự hủy nếu state bị treo cũ

  let isLoopRunning = false;
  let activeRunId = null;
  let stopRequested = false;

  console.log("%c[PlayerAuctions Auto] Content Script đã sẵn sàng!", "color: #16a34a; font-weight: bold;");

  // ==========================================
  // 0. QUẢN LÝ TRẠNG THÁI BỀN VỮNG (CHROME.STORAGE.LOCAL)
  // ==========================================
  function getState() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([STORAGE_KEY], (result) => {
          resolve(result ? result[STORAGE_KEY] || null : null);
        });
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function saveState(patch) {
    const current = (await getState()) || {};
    const next = {
      ...current,
      ...patch,
      updatedAt: Date.now()
    };
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set({ [STORAGE_KEY]: next }, () => resolve(next));
      } catch (e) {
        resolve(next);
      }
    });
  }

  function clearState() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set(
          { [STORAGE_KEY]: { status: "idle", updatedAt: Date.now() } },
          () => resolve()
        );
      } catch (e) {
        resolve();
      }
    });
  }

  async function isRunStillActive(runId) {
    if (stopRequested) return false;
    const state = await getState();
    return !!(state && state.status === "running" && state.runId === runId);
  }

  const delay = (ms) => new Promise((r) => setTimeout(r, ms));

  // Delay có kiểm tra lệnh Dừng mỗi 500ms để phản hồi ngay lập tức khi bấm Stop
  async function smartDelay(ms, runId) {
    const step = 500;
    let remaining = ms;
    while (remaining > 0) {
      if (runId && !(await isRunStillActive(runId))) return false;
      const chunk = Math.min(step, remaining);
      await delay(chunk);
      remaining -= chunk;
    }
    return true;
  }

  // ==========================================
  // 1. TRÍCH XUẤT 3 THÀNH PHẦN (USERNAME, TITLE, BODY)
  // ==========================================
  function parseData(str) {
    let lines = str
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l !== "");

    if (lines.length < 3) {
      console.error("Dữ liệu không đủ số dòng (cần ít nhất Username, Title và thông tin Body).");
      return null;
    }

    let username = lines[0];
    let title = lines[1];
    let bodyRawText = lines.slice(2).join("\n");

    let data = {};
    let lastKey = null;
    for (let i = 2; i < lines.length; i++) {
      let line = lines[i];
      let index = line.indexOf(":");
      if (index !== -1) {
        let key = line.substring(0, index).trim();
        let val = line.substring(index + 1).trim();
        data[key] = val;
        lastKey = key;
      } else if (lastKey) {
        if (line.startsWith(",")) {
          data[lastKey] += line;
        } else {
          data[lastKey] += " " + line;
        }
      }
    }

    return { username, title, bodyRawText, data };
  }

  // ==========================================
  // 2. CÔNG CỤ HỖ TRỢ AUTOMATION (WAIT, NATIVE INPUT)
  // ==========================================
  const waitForElement = (selector, timeout = 10000) => {
    return new Promise((resolve) => {
      const el = document.querySelector(selector);
      if (el) return resolve(el);

      if (!document.body) {
        const pollTimer = setInterval(() => {
          const found = document.querySelector(selector);
          if (found) {
            clearInterval(pollTimer);
            resolve(found);
          }
        }, 200);
        setTimeout(() => {
          clearInterval(pollTimer);
          resolve(null);
        }, timeout);
        return;
      }

      const observer = new MutationObserver(() => {
        const found = document.querySelector(selector);
        if (found) {
          observer.disconnect();
          resolve(found);
        }
      });

      observer.observe(document.body, { childList: true, subtree: true });

      setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, timeout);
    });
  };

  function setNativeValue(element, value, skipBlur = false) {
    if (!element) return;
    const valueSetter = Object.getOwnPropertyDescriptor(element, "value")?.set;
    const prototype = Object.getPrototypeOf(element);
    const prototypeValueSetter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;

    if (prototypeValueSetter && valueSetter !== prototypeValueSetter) {
      prototypeValueSetter.call(element, value);
    } else if (valueSetter) {
      valueSetter.call(element, value);
    } else {
      element.value = value;
    }
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    if (!skipBlur) {
      element.dispatchEvent(new Event("blur", { bubbles: true }));
    }
  }

  // ==========================================
  // 3. BỘ TÍNH GIÁ CHÍNH XÁC TỪ ELDORADOEXTENSION V4
  // ==========================================
  function calculatePrice(titleText, parsedData) {
    let _raw = (titleText || "").toLowerCase();
    let _c1 = _raw.replace(/\u00A0/g, " ");
    let _c2 = _c1.replace(/\n/g, " ");
    let _clean = _c2.replace(/,/g, " ").replace(/\s+/g, " ").trim();

    // 1. _bBonus (Year Bonus)
    let _bBonus = 0;
    if (
      _clean.includes("account 2016") || _clean.includes("acc 2016") ||
      _clean.includes("account 2017") || _clean.includes("acc 2017") ||
      _clean.includes("account 2018") || _clean.includes("acc 2018") ||
      _clean.includes("account 2019") || _clean.includes("acc 2019")
    ) {
      _bBonus = 0.7;
    }

    // 2. _cBonus (Level)
    let _lvlNum = 0;
    let lvlMatch = _clean.match(/(?:level|lv)\s*(\d+)/);
    if (lvlMatch) {
      _lvlNum = parseInt(lvlMatch[1], 10);
    }
    let _cBonus = 0;
    if (_lvlNum > 0) {
      if (_lvlNum < 30) _cBonus = -0.2;
      else if (_lvlNum >= 40 && _lvlNum <= 48) _cBonus = 0.1;
      else if (_lvlNum === 49) _cBonus = 0.3;
      else if (_lvlNum === 50) _cBonus = 1.0;
      else if (_lvlNum === 51) _cBonus = 1.1;
      else if (_lvlNum >= 52 && _lvlNum <= 58) _cBonus = 1.5;
      else if (_lvlNum === 59) _cBonus = 1.7;
      else if (_lvlNum === 60) _cBonus = 2.0;
      else if (_lvlNum === 61) _cBonus = 2.1;
      else if (_lvlNum >= 62 && _lvlNum <= 68) _cBonus = 2.5;
      else if (_lvlNum === 69) _cBonus = 2.7;
      else if (_lvlNum >= 70) _cBonus = 3.0;
    }

    // 3. _dBonus (Pokemon Count)
    let _txtPkm = _clean.replace(/\bpkm\b/g, "pokemon");
    let pkmMatch = _txtPkm.match(/(\d+)\s*pokemon/);
    let _pkmNum = pkmMatch ? parseInt(pkmMatch[1], 10) : 0;
    let _dBonus = 0;
    if (pkmMatch) {
      if (_pkmNum < 100) _dBonus = -0.2;
      else if (_pkmNum >= 250 && _pkmNum < 400) _dBonus = 0.1;
      else if (_pkmNum >= 400) _dBonus = 0.2;
    }

    // 4. _bagBonus
    let bagMatch = _clean.match(/bag items\s*(\d+)/) || _clean.match(/bag\s*(\d+)/);
    let _bagNum = bagMatch ? parseInt(bagMatch[1], 10) : 0;
    let _hasStardust = _clean.includes("stardust");
    let _bagBonus = 0;
    if (bagMatch) {
      if (_bagNum >= 800 && _hasStardust) _bagBonus = 0.2;
      else if (_bagNum >= 800) _bagBonus = 0.1;
      else if (_bagNum >= 750 && _hasStardust) _bagBonus = 0.1;
    }

    // 5. _ubMythBonus
    let ubMatch = _clean.match(/(\d+)\s*ultra beasts iv 100/);
    let _vUb = ubMatch ? parseInt(ubMatch[1], 10) : 0;
    let mythMatch = _clean.match(/(\d+)\s*mythical iv 100/);
    let _vMyth = mythMatch ? parseInt(mythMatch[1], 10) : 0;
    let _ubMythBonus = (_vUb + _vMyth) * 0.2;

    // Tính Cột A (TỔNG ITEMS) giống Sheet
    const getCount = (regex) => {
      let match = _clean.match(regex);
      return match ? parseInt(match[1], 10) : 0;
    };
    let shinyCount = getCount(/(\d+)\s*shiny(?!\s*legend)/);
    let legendCount = getCount(/(\d+)\s*legend(?!\s*iv)/);
    let iv100Count = getCount(/(\d+)\s*iv\s*100/);
    let shinyLegendCount = getCount(/(\d+)\s*shiny\s*legend/);
    let shadowLegendCount = getCount(/(\d+)\s*shadow\s*legend/);
    let legendIv100Count = getCount(/(\d+)\s*legend\s*iv\s*100/);

    let a2TotalItems = shinyCount + legendCount + iv100Count + shinyLegendCount + shadowLegendCount + legendIv100Count;
    if (parsedData && parsedData["Tổng Items"]) {
      a2TotalItems = parseInt(parsedData["Tổng Items"], 10) || a2TotalItems;
    }

    // _base
    let _base = 3 + (a2TotalItems - 5) * 0.1;

    // _res1
    let _res1 = _base + _bBonus + _cBonus + _dBonus + _bagBonus + _ubMythBonus;

    // Regex bổ sung cho _res2 và _ratio
    let _textForRegex = _clean
      .replace(/shiny legend/g, "shinyleg")
      .replace(/shadow legend/g, "shadowleg")
      .replace(/legend iv 100/g, "legendiv");

    const extractRegex = (regexStr) => {
      let match = _textForRegex.match(new RegExp("(\\d+)\\s*" + regexStr + "\\b"));
      return match ? parseInt(match[1], 10) : 0;
    };

    let _legend = extractRegex("legend");
    let _shiny = extractRegex("shiny");
    let _shinyLeg = extractRegex("shinyleg");
    let _shadowLeg = extractRegex("shadowleg");

    // _res2
    let _res2_raw = 9.3 - ((59 - a2TotalItems) / 10) + ((_legend + _shinyLeg + _shadowLeg) / 10);
    let _res2_adj = _res2_raw > 11 ? _res2_raw * 0.898 : _res2_raw;

    // _ratio
    let _ratio = 0;
    if (_shiny === 0) {
      _ratio = _legend > 0 ? 1 : 0;
    } else {
      _ratio = _legend / _shiny;
    }

    // Tính _megaBonus và _mythicalBonusExt từ extension.txt
    let _megaBonus = 0;
    let megaStr = parsedData ? parsedData["Quantity Mega Energy"] : undefined;
    if (megaStr !== undefined) {
      let megaEnergyCount = 0;
      if (/^\d+$/.test(megaStr.trim())) {
        megaEnergyCount = parseInt(megaStr.trim(), 10);
      } else {
        let matches = megaStr.match(/\(/g);
        megaEnergyCount = matches ? matches.length : 0;
      }

      if (megaEnergyCount === 0) _megaBonus = -0.4;
      else if (megaEnergyCount >= 30) _megaBonus = 2.5;
      else if (megaEnergyCount >= 24) _megaBonus = 2.0;
      else if (megaEnergyCount >= 18) _megaBonus = 1.2;
      else if (megaEnergyCount >= 12) _megaBonus = 0.3;
      else if (megaEnergyCount >= 6) _megaBonus = 0.1;
    }

    let _mythicalBonusExt = 0;
    let mythicalStr = parsedData ? parsedData["Quantity Mythical"] : undefined;
    if (mythicalStr !== undefined) {
      let mythicalCount = parseInt(mythicalStr, 10) || 0;
      if (mythicalCount >= 50) _mythicalBonusExt = 1.0;
      else if (mythicalCount >= 25) _mythicalBonusExt = 0.5;
      else if (mythicalCount >= 20) _mythicalBonusExt = 0.4;
      else if (mythicalCount >= 15) _mythicalBonusExt = 0.3;
      else if (mythicalCount >= 10) _mythicalBonusExt = 0.2;
      else if (mythicalCount >= 5) _mythicalBonusExt = 0.1;
    }

    let finalValue = 0;
    if (_ratio >= 0.5) {
      finalValue = _res1;
    } else {
      finalValue = _res2_adj > _res1 ? _res1 : _res2_adj;
    }

    finalValue += _megaBonus + _mythicalBonusExt;

    let rounded = Math.round(finalValue * 10) / 10;
    return Number(Math.max(0, rounded).toFixed(2)).toString();
  }

  // ==========================================
  // 4. HÀM CHỌN NG-ZORRO ANT-SELECT DROPDOWN
  // ==========================================
  async function selectNzDropdown(selectSelector, targetText) {
    const selectElem = document.querySelector(selectSelector);
    if (!selectElem) {
      console.warn("Không tìm thấy select:", selectSelector);
      return false;
    }

    const trigger = selectElem.querySelector(".ant-select-selector") || selectElem;
    trigger.click();
    await delay(400);

    let matchedOption = null;
    const targetLower = targetText.trim().toLowerCase();

    for (let i = 0; i < 20; i++) {
      const options = Array.from(document.querySelectorAll(
        ".cdk-overlay-pane nz-option-item, .cdk-overlay-pane .ant-select-item-option, .ant-select-dropdown .ant-select-item"
      ));

      matchedOption = options.find((opt) => {
        const title = (opt.getAttribute("title") || "").trim().toLowerCase();
        const text = (opt.textContent || "").trim().toLowerCase();
        return title === targetLower || text.includes(targetLower);
      });

      if (matchedOption) break;
      await delay(150);
    }

    if (matchedOption) {
      matchedOption.click();
      console.log(`Đã chọn [${targetText}] cho [${selectSelector}]`);
      await delay(300);
      return true;
    } else {
      console.warn(`Không tìm thấy option [${targetText}] cho [${selectSelector}]`);
      trigger.click();
      return false;
    }
  }

  // ==========================================
  // 5. HÀM CHỌN RADIO TRONG RADIO-GROUP
  // ==========================================
  async function selectRadioInGroup(groupSelector, optionText) {
    const group = document.querySelector(groupSelector);
    if (!group) return false;
    const radios = Array.from(group.querySelectorAll(".ant-radio-wrapper, label[nz-radio], span[nz-radio]"));
    const matched = radios.find((r) => r.textContent.trim().toLowerCase().includes(optionText.toLowerCase()));
    if (matched) {
      const input = matched.querySelector("input[type='radio']") || matched;
      input.click();
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await delay(150);
      return true;
    }
    return false;
  }

  // ==========================================
  // 6. XỬ LÝ HÌNH ẢNH (part_0.jpg -> part_5.jpg) & BUILD DESCRIPTION
  // ==========================================
  async function loadAccountImages(username) {
    const images = [];

    for (let partIndex = 0; partIndex <= 5; partIndex++) {
      const fileName = `part_${partIndex}.jpg`;
      const url = `http://localhost:8080/${encodeURIComponent(username)}/${fileName}`;
      try {
        const res = await fetch(url);
        if (res.ok) {
          const blob = await res.blob();
          if (blob && blob.size > 0) {
            images.push({
              name: fileName,
              blob: blob,
              file: new File([blob], fileName, { type: "image/jpeg" })
            });
            console.log(`Đã tải ${fileName} cho ${username} (${(blob.size / 1024).toFixed(1)} KB)`);
          }
        } else {
          if (partIndex === 0) {
            console.warn(`Không tìm thấy part_0.jpg cho ${username} tại: ${url}`);
          }
        }
      } catch (e) {
        if (partIndex === 0) {
          console.warn(`Lỗi khi fetch part_0.jpg cho ${username}:`, e);
        }
      }
    }

    return images;
  }

  // Hàm tìm thẻ input[type="file"] của GALLERY MODAL (TUYỆT ĐỐI KHÔNG LẤY CỦA COVER IMAGE)
  function getGalleryFileInput() {
    const cardDetails = document.querySelector("#cardDetails, .gallery-container");
    if (cardDetails) {
      const input = cardDetails.querySelector('input[type="file"]');
      if (input && !input.closest("app-image-upload")) return input;
    }

    const modalContent = document.querySelector(".ant-modal-content");
    if (modalContent) {
      const input = modalContent.querySelector('input[type="file"]');
      if (input && !input.closest("app-image-upload")) return input;
    }

    const allInputs = Array.from(document.querySelectorAll('input[type="file"]'));
    const target = allInputs.find((inp) => {
      if (inp.closest("app-image-upload") || inp.closest(".file-upload") || inp.closest(".card-btn-upload")) {
        return false;
      }
      return inp.closest("#cardDetails") || inp.closest(".gallery-container") || inp.hasAttribute("multiple");
    });

    return target || null;
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  }

  async function uploadImagesViaGallery(imageItems) {
    if (!imageItems || imageItems.length === 0) return [];

    console.log(`Bắt đầu quy trình Upload qua Gallery PlayerAuctions cho ${imageItems.length} ảnh (tuần tự từng ảnh part_0..part_5)...`);

    let uploadBtn = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const btns = Array.from(
        document.querySelectorAll("button.tox-tbtn, .tox-toolbar button, .tox-toolbar__group button")
      );
      uploadBtn = btns.find((b) => (b.textContent || "").trim().toLowerCase().includes("image upload"));
      if (uploadBtn) break;
      await delay(300);
    }

    if (!uploadBtn) {
      console.warn("Không tìm thấy nút 'Image Upload' trên thanh toolbar TinyMCE!");
      return null;
    }

    uploadBtn.click();
    await delay(700);

    let modalOpened = false;
    for (let i = 0; i < 20; i++) {
      const modal = document.querySelector("#cardDetails");
      if (modal && (!modal.classList.contains("mfp-hide") || modal.style.display !== "none")) {
        modalOpened = true;
        break;
      }
      await delay(200);
    }

    if (!modalOpened) {
      console.warn("Popup gallery '#cardDetails' không hiển thị sau khi click Image Upload!");
      return null;
    }

    const uploadedUrls = [];

    for (let idx = 0; idx < imageItems.length; idx++) {
      const item = imageItems[idx];
      console.log(`\n--- [Gallery Upload ${idx + 1}/${imageItems.length}]: Bắt đầu tải lên ${item.name}... ---`);

      const currentKnownUrls = new Set(
        Array.from(document.querySelectorAll("#cardDetails img.card-img-top, .gallery-container img.card-img-top"))
          .map((img) => img.src)
          .filter(Boolean)
      );

      const dataUrl = await blobToDataUrl(item.blob);
      if (!dataUrl) {
        console.warn(`Không chuyển đổi được dataUrl cho ${item.name}`);
        continue;
      }

      window.postMessage(
        {
          source: "PA_EXTENSION",
          action: "UPLOAD_SINGLE_IMAGE",
          image: { name: item.name, dataUrl: dataUrl }
        },
        "*"
      );

      try {
        const fileInput = getGalleryFileInput();
        if (fileInput) {
          const dt = new DataTransfer();
          dt.items.add(item.file);
          fileInput.value = "";
          fileInput.files = dt.files;
          fileInput.dispatchEvent(new Event("input", { bubbles: true }));
          fileInput.dispatchEvent(new Event("change", { bubbles: true }));
        }
      } catch (e) {}

      let newlyAddedSrc = null;
      const maxWaitPerImageMs = 25000;
      const pollIntervalMs = 600;
      let elapsedThisImage = 0;

      while (elapsedThisImage < maxWaitPerImageMs) {
        await delay(pollIntervalMs);
        elapsedThisImage += pollIntervalMs;

        const currentImgs = Array.from(
          document.querySelectorAll("#cardDetails img.card-img-top, .gallery-container img.card-img-top")
        );

        for (const img of currentImgs) {
          if (img.src && !currentKnownUrls.has(img.src) && !uploadedUrls.includes(img.src)) {
            newlyAddedSrc = img.src;
            break;
          }
        }

        if (newlyAddedSrc) {
          uploadedUrls.push(newlyAddedSrc);
          console.log(`=> [Thành công ${idx + 1}/${imageItems.length}] ${item.name} đã lên Azure CDN: ${newlyAddedSrc}`);
          break;
        }
      }

      if (!newlyAddedSrc) {
        console.warn(`[Gallery Upload] Không bắt được URL CDN mới cho ${item.name} sau ${maxWaitPerImageMs / 1000}s`);
      }

      await delay(800);
    }

    console.log(`Đã hoàn tất vòng lặp upload gallery. Tổng link CDN thu thập được: ${uploadedUrls.length}/${imageItems.length}`);

    closeGalleryModal();
    await delay(500);

    return uploadedUrls;
  }

  function closeGalleryModal() {
    console.log("Đang kích hoạt quy trình đóng popup Insert Image (Ng-Zorro Modal)...");

    try {
      window.postMessage(
        {
          source: "PA_EXTENSION",
          action: "CLOSE_GALLERY_MODAL"
        },
        "*"
      );
    } catch (e) {}

    function triggerCloseClick(el) {
      if (!el) return;
      try { el.focus(); } catch (e) {}
      const eventOptions = { bubbles: true, cancelable: true, view: window, detail: 1 };
      try { el.dispatchEvent(new PointerEvent("pointerdown", eventOptions)); } catch (e) {}
      try { el.dispatchEvent(new MouseEvent("mousedown", eventOptions)); } catch (e) {}
      try { el.dispatchEvent(new PointerEvent("pointerup", eventOptions)); } catch (e) {}
      try { el.dispatchEvent(new MouseEvent("mouseup", eventOptions)); } catch (e) {}
      try { el.dispatchEvent(new MouseEvent("click", eventOptions)); } catch (e) {}
      try { el.click(); } catch (e) {}
    }

    const closeSelectors = [
      "button[nz-modal-close]",
      "button.ant-modal-close",
      ".ant-modal-close-x",
      ".anticon-close",
      "button[aria-label='Close'].ant-modal-close",
      ".ant-modal-content button.ant-modal-close",
      ".ant-modal-close"
    ];

    const cardDetails = document.querySelector("#cardDetails");
    const modalContent = cardDetails ? cardDetails.closest(".ant-modal-content") : null;

    if (modalContent) {
      for (const sel of closeSelectors) {
        const target = modalContent.querySelector(sel);
        if (target) {
          triggerCloseClick(target);
          console.log(`Đã click nút close trong modalContent: [${sel}]`);
        }
      }
    }

    for (const sel of closeSelectors) {
      const targets = Array.from(document.querySelectorAll(sel));
      for (const target of targets) {
        triggerCloseClick(target);
      }
    }

    try {
      const escEvent = new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true
      });
      document.dispatchEvent(escEvent);
      window.dispatchEvent(escEvent);
    } catch (e) {}

    const wraps = Array.from(document.querySelectorAll(".ant-modal-wrap, .ant-modal-mask, .cdk-overlay-backdrop"));
    for (const wrap of wraps) {
      triggerCloseClick(wrap);
    }

    setTimeout(() => {
      try {
        const allOverlays = document.querySelectorAll(
          ".ant-modal-wrap, .ant-modal-mask, .cdk-overlay-pane, .cdk-overlay-backdrop, nz-modal-container"
        );
        allOverlays.forEach((ov) => {
          if (
            ov.querySelector("#cardDetails") ||
            ov.classList.contains("ant-modal-wrap") ||
            ov.classList.contains("ant-modal-mask") ||
            ov.classList.contains("cdk-overlay-backdrop")
          ) {
            ov.style.display = "none";
            ov.remove();
          }
        });

        if (cardDetails) {
          cardDetails.classList.add("mfp-hide");
          cardDetails.style.display = "none";
        }

        document.body.style.overflow = "";
        document.documentElement.style.overflow = "";
        document.body.classList.remove("ant-scrolling-effect");
        console.log("Đã hoàn tất dọn dẹp đóng popup Insert Image.");
      } catch (e) {}
    }, 150);
  }

  function processImageToBase64(blob) {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxWidth = 1000;
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
        resolve(dataUrl);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      };
      img.src = url;
    });
  }

  async function prepareImagesHtml(username, config) {
    const imageItems = await loadAccountImages(username);
    if (imageItems.length === 0) {
      console.warn(`Không tìm thấy ảnh nào cho tài khoản: ${username}`);
      return "";
    }

    let finalUrls = [];

    if (config.imageMethod !== "base64") {
      try {
        const cdnUrls = await uploadImagesViaGallery(imageItems);
        if (cdnUrls && cdnUrls.length > 0) {
          finalUrls = cdnUrls;
          console.log(`Sử dụng ${finalUrls.length} link ảnh Azure CDN trong Description.`);
        } else {
          console.warn("Upload qua Gallery không hoàn tất, tự động chuyển sang fallback Base64...");
        }
      } catch (err) {
        console.error("Lỗi khi upload gallery:", err);
        console.log("Tự động chuyển sang fallback Base64...");
      } finally {
        closeGalleryModal();
      }
    }

    if (finalUrls.length === 0) {
      console.log("Đang nén và chuyển đổi ảnh sang Base64...");
      for (const item of imageItems) {
        const base64 = await processImageToBase64(item.blob);
        if (base64) {
          finalUrls.push(base64);
        }
      }
    }

    return finalUrls
      .map(
        (src) =>
          `<p style="text-align: center; margin: 15px 0;"><img src="${src}" style="max-width: 100%; height: auto; border: 1px solid #ddd; border-radius: 4px;" /></p>`
      )
      .join("\n");
  }

  async function buildDescriptionHtml(username, config) {
    const imagesHtml = await prepareImagesHtml(username, config);

    return `
<p>Visit my PlayerAurtion's store to view all my Summoners War Accounts (Cheap, Rare and many types):</p>
<p><a href="https://www.playerauctions.com/store/tradaik5/" target="_blank">playerauctions.com/store/tradaik5/</a></p>
<p><br /></p>
<p><strong>✅ Welcome to my account ✅</strong></p>
<p><br /></p>
${imagesHtml}
<p><br /></p>
<p><strong>*How to BUY:</strong></p>
<p>1. Click “Buy Now” to place an order once you have found a For Sale Offer you would like to purchase. You’ll be guided through the fast, FREE, and easy PlayerAuctions Account Registration and Account Verification processes as required.</p>
<p>2. Securely send your payment through the Checkout process to PlayerAuctions, where it is protected by PlayerGuardian.</p>
<p>3. After making the payment, please check the order at Order -&gt; My order (buying).</p>
<p>&nbsp;- If you pay using crypto the order status will change to &quot;Pending Buyer Inspection&quot;, check your email( include spam folder), &nbsp; account information will be sent to your email within 20 minutes.</p>
<p>&nbsp;- If you use other methods the order status will change to &quot;Verifying Payment&quot;, now you need to check your email and &nbsp; provide the website with documents to verify that your payment is legitimate( verification only when you first buy). &nbsp; Immediately after a full offer, the site will need few hours to complete the payment verification process. Once they confirm &nbsp; your payment is legal, the order status will change to &quot;Pending Buyer Inspection&quot;, check your email again( include spam &nbsp; folder), account information will be sent to your email within 20 minutes.</p>
<p>4. After that, you will receive account id and password. Please choose method Pokemon Trainer Central, copy username and password to login.</p>
<p>5. Next, you have to link your Facebook or Apple ID first, so you can unlink my Gmail and link your Gmail.</p>
<p>6. Then logout and login via Google, so you can unlink the Niantic account and link to your Niantic account.</p>
<p><br /></p>
<p><strong>❤ LOVE DEAL FOR U❤️</strong></p>
    `.trim();
  }

  // ==========================================
  // 7. HÀM SET NỘI DUNG CHO TINYMCE DESCRIPTION
  // ==========================================
  function setTinyMCEContent(htmlContent) {
    try {
      window.postMessage(
        {
          source: "PA_EXTENSION",
          action: "SET_TINYMCE",
          html: htmlContent
        },
        "*"
      );
    } catch (e) {
      console.warn("Lỗi gửi message SET_TINYMCE:", e);
    }

    try {
      const iframe = document.querySelector('app-editor iframe.tox-edit-area__iframe') || document.querySelector('iframe[id*="tinymce"]');
      if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
        iframe.contentDocument.body.innerHTML = htmlContent;
        iframe.contentDocument.body.dispatchEvent(new Event("input", { bubbles: true }));
        iframe.contentDocument.body.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } catch (e) {}

    try {
      const textareas = document.querySelectorAll("app-editor textarea");
      textareas.forEach((ta) => {
        ta.value = htmlContent;
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        ta.dispatchEvent(new Event("change", { bubbles: true }));
      });
    } catch (e) {}

    try {
      const placeholder = document.querySelector(".custom-tinymce-placeholder");
      if (placeholder) placeholder.style.display = "none";
    } catch (e) {}
  }

  // ==========================================
  // 8. ĐIỀU HƯỚNG VÀ CHỌN GAME / PRODUCT
  // ==========================================
  async function executeNavigationFlow(runId) {
    console.log("Bắt đầu executeNavigationFlow...");

    function triggerFullClick(el) {
      if (!el) return;
      try { el.focus(); } catch (e) {}
      const opts = { bubbles: true, cancelable: true, view: window };
      try { el.dispatchEvent(new MouseEvent("mousedown", opts)); } catch (e) {}
      try { el.dispatchEvent(new MouseEvent("mouseup", opts)); } catch (e) {}
      try { el.dispatchEvent(new MouseEvent("click", opts)); } catch (e) {}
      try { el.click(); } catch (e) {}
    }

    // Click chuyên biệt cho item trong ngb-typeahead-window (KHÔNG gọi focus() làm blur input!)
    async function clickTypeaheadOption(el) {
      if (!el) return;
      // Ưu tiên 1: Click trực tiếp trong Main World (Angular Zone)
      try {
        window.postMessage({ source: "PA_EXTENSION", action: "SELECT_GAME", gameName: "pokemon go" }, "*");
      } catch (e) {}

      await delay(350);

      // Dự phòng 2: Nếu dropdown vẫn còn mở và chưa hiện .game-products -> click ở Isolated World
      if (el.isConnected && !document.querySelector(".game-products, .card-account")) {
        try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
        const eventOpts = { bubbles: true, cancelable: true, view: window };
        try { el.dispatchEvent(new MouseEvent("mouseenter", eventOpts)); } catch (e) {}
        try { el.dispatchEvent(new MouseEvent("mousedown", eventOpts)); } catch (e) {}
        try { el.dispatchEvent(new MouseEvent("mouseup", eventOpts)); } catch (e) {}
        try { el.click(); } catch (e) {}
      }
    }

    function findPokemonGoOption() {
      const options = Array.from(document.querySelectorAll(
        "ngb-typeahead-window button, ngb-typeahead-window .dropdown-item, .dropdown-menu .dropdown-item, button[id*='ngb-typeahead']"
      ));

      // 1. Ưu tiên khớp CHÍNH XÁC "Pokémon Go"
      let btn = options.find((opt) => {
        const txt = (opt.textContent || "").toLowerCase().replace(/é/g, "e").trim();
        return txt === "pokemon go";
      });

      // 2. Dự phòng
      if (!btn) {
        btn = options.find((opt) => {
          const txt = (opt.textContent || "").toLowerCase().replace(/é/g, "e").trim();
          return (
            (txt === "pokemon go" || txt.startsWith("pokemon go ")) &&
            !txt.includes("champions") &&
            !txt.includes("pocket") &&
            !txt.includes("pokopia") &&
            !txt.includes("unite") &&
            !txt.includes("legends") &&
            !txt.includes("games")
          );
        });
      }
      return btn;
    }

    // 1. Trường hợp 1: Đang ở màn hình app-success (Offer trước vừa tạo thành công)
    const appSuccess = document.querySelector("app-success");
    if (appSuccess) {
      console.log("Phát hiện màn hình app-success -> Chờ 2s rồi nhấn 'CREATE NEW OFFER'...");
      if (!(await smartDelay(2000, runId))) return false;

      let createNewBtn = appSuccess.querySelector('a[routerlink="/offers/creation"], a[href="/offers/creation"]');
      if (!createNewBtn) {
        const allLinks = Array.from(appSuccess.querySelectorAll("a, button"));
        createNewBtn = allLinks.find((el) => (el.textContent || "").trim().toUpperCase().includes("CREATE NEW OFFER"));
      }

      if (createNewBtn) {
        console.log("Đang click nút 'CREATE NEW OFFER' trên app-success...");
        // Lưu ý: Nếu nút này gây reload toàn trang, content_script.js trên trang mới sẽ tự động resume!
        createNewBtn.click();
      } else {
        console.log("Không thấy nút trên app-success, điều hướng trực tiếp sang /offers/creation...");
        window.location.href = "/offers/creation";
        await delay(5000);
        return "NAVIGATING";
      }

      let gameReady = await waitForElement('app-index, input#typeahead-focus, input[placeholder="Select a game..."]', 12000);

      // Dự phòng: nếu vẫn ở app-success sau 12s -> điều hướng thẳng sang /offers/creation (content_script tự resume!)
      if (!gameReady && document.querySelector("app-success")) {
        console.log("Vẫn còn ở app-success -> Điều hướng trực tiếp sang /offers/creation (auto-resume)...");
        window.location.href = "/offers/creation";
        await delay(5000);
        return "NAVIGATING";
      }

      console.log("Đã chuyển từ app-success sang trang chọn game. Chờ 3s để server tải getGames...");
      if (!(await smartDelay(3000, runId))) return false;
    }

    // 2. Trường hợp 2: Đang ở trang For Sale Offers ban đầu (app-active-offers) -> Nhấn Create Offer
    const activeOffers = document.querySelector("app-active-offers");
    if (activeOffers) {
      console.log("Đang ở app-active-offers -> Chờ 1.5s trước khi bấm Create Offer...");
      if (!(await smartDelay(1500, runId))) return false;

      let createOfferLink = activeOffers.querySelector('a[routerlink="/offers/creation"], a[href="/offers/creation"]');
      if (!createOfferLink) {
        const allLinks = Array.from(activeOffers.querySelectorAll("a, button"));
        createOfferLink = allLinks.find((el) => (el.textContent || "").trim().toLowerCase().includes("create offer"));
      }
      if (createOfferLink) {
        console.log("Đã tìm thấy nút Create Offer trên app-active-offers -> Clicking...");
        createOfferLink.click();
        await waitForElement('app-index, input#typeahead-focus, input[placeholder="Select a game..."]', 15000);
        console.log("Chờ 3s để Angular khởi tạo và API getGames tải dữ liệu...");
        if (!(await smartDelay(3000, runId))) return false;
      }
    }

    // 3. Nếu chưa mở form (app-account), thực hiện chọn game Pokémon Go và Product Accounts trên app-index
    const accountFormAlready = document.querySelector("app-account");
    if (!accountFormAlready) {
      let existingCardAccount = document.querySelector(".card-account, .game-products .card-account");

      if (!existingCardAccount) {
        const gameInputSelector = 'app-index input#typeahead-focus, input#typeahead-focus, input[placeholder="Select a game..."], .game-search input';
        const initialGameInput = await waitForElement(gameInputSelector, 20000);

        if (initialGameInput) {
          console.log("Đã tìm thấy ô nhập game (#typeahead-focus). Chờ 2s để PlayerAuctions tải danh sách games...");
          if (!(await smartDelay(2000, runId))) return false;

          let selectedGame = false;
          const maxGameAttempts = 18;

          for (let attempt = 0; attempt < maxGameAttempts; attempt++) {
            if (!(await isRunStillActive(runId))) return false;

            // Kiểm tra nếu danh mục sản phẩm Accounts đã xuất hiện thì dừng lặp
            if (document.querySelector(".card-account, .game-products")) {
              selectedGame = true;
              console.log("Đã thấy danh sách sản phẩm game (Accounts)!");
              break;
            }

            // Luôn truy vấn lại thẻ input LIVE trong DOM
            const liveGameInput = document.querySelector(gameInputSelector);
            if (!liveGameInput) {
              console.log(`[Chọn Game lần ${attempt + 1}/${maxGameAttempts}]: Chưa thấy input#typeahead-focus, chờ 1.5s...`);
              if (!(await smartDelay(1500, runId))) return false;
              continue;
            }

            console.log(`[Chọn Game lần ${attempt + 1}/${maxGameAttempts}]: Đang mở dropdown & chọn Pokémon Go...`);

            // BƯỚC A: Thử mở dropdown typeahead-focus trực tiếp (focus + click không gõ chữ, giống thao tác người dùng click)
            let matchedOption = findPokemonGoOption();
            if (!matchedOption) {
              try {
                window.postMessage({ source: "PA_EXTENSION", action: "OPEN_GAME_DROPDOWN" }, "*");
              } catch (e) {}
              try {
                liveGameInput.focus();
                liveGameInput.dispatchEvent(new FocusEvent("focus", { bubbles: true }));
                liveGameInput.click();
              } catch (e) {}

              for (let p = 0; p < 5; p++) {
                await delay(200);
                matchedOption = findPokemonGoOption();
                if (matchedOption) break;
              }
            }

            // BƯỚC B: Nếu click trống chưa bung dropdown -> gõ từ khóa lọc "Pokémon Go" / "Pokemon Go"
            if (!matchedOption) {
              const searchTerm = attempt % 2 === 0 ? "Pokémon Go" : "Pokemon Go";
              setNativeValue(liveGameInput, "", true);
              await delay(200);
              setNativeValue(liveGameInput, searchTerm, true);
              try {
                liveGameInput.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: searchTerm }));
              } catch (e) {}
              liveGameInput.dispatchEvent(new Event("input", { bubbles: true }));
              liveGameInput.dispatchEvent(new Event("change", { bubbles: true }));

              try {
                window.postMessage({ source: "PA_EXTENSION", action: "TRIGGER_GAME_SEARCH", searchTerm }, "*");
              } catch (e) {}

              for (let poll = 0; poll < 10; poll++) {
                await delay(200);
                matchedOption = findPokemonGoOption();
                if (matchedOption) break;
              }
            }

            // BƯỚC C: Nếu đã thấy nút Pokémon Go -> Click chọn & XÁC NHẬN .game-products thực sự xuất hiện
            if (matchedOption) {
              console.log(`Đã tìm thấy chính xác game [${matchedOption.textContent.trim()}] -> Clicking...`);
              await clickTypeaheadOption(matchedOption);

              console.log("Chờ danh mục sản phẩm (Accounts) load ra từ server...");
              let prodEl = await waitForElement(".game-products, ul.row .card-account", 10000);
              if (!prodEl) {
                console.log("Chưa thấy .game-products, thử nhấn Enter trên input...");
                try {
                  liveGameInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, which: 13, bubbles: true }));
                } catch (e) {}
                prodEl = await waitForElement(".game-products, ul.row .card-account", 5000);
              }

              if (prodEl) {
                selectedGame = true;
                console.log("Đã chọn Pokémon Go thành công và danh mục sản phẩm đã hiển thị!");
                if (!(await smartDelay(2000, runId))) return false;
                break;
              } else {
                console.warn(`[Chọn Game lần ${attempt + 1}]: Click chưa làm hiện danh mục sản phẩm, thử lại...`);
                if (!(await smartDelay(1500, runId))) return false;
              }
            } else {
              console.log(`[Chọn Game lần ${attempt + 1}]: Server đang load getGames, chờ 1.8s rồi thử lại...`);
              if (!(await smartDelay(1800, runId))) return false;
            }
          }

          if (!selectedGame) {
            console.warn("Hết thời gian chờ typeahead Pokémon Go!");
          }
        }
      }

      // 4. Chọn Category / Product: Accounts
      console.log("Đang tìm và chọn sản phẩm Accounts...");
      const cardAccountEl = await waitForElement(".game-products, ul.row .card-account, .card-account", 15000);
      if (cardAccountEl) {
        const targetBtn = document.querySelector(".card-account") || cardAccountEl;
        const parentBtn = targetBtn.closest('li[role="button"]') || targetBtn.closest("li") || targetBtn;
        triggerFullClick(parentBtn);
        console.log("Đã click chọn Accounts! Chờ 3s để form app-account render...");
        if (!(await smartDelay(3000, runId))) return false;
      } else {
        const allCards = Array.from(document.querySelectorAll(".game-products li, .game-products .product-box"));
        const accountCard = allCards.find((c) => (c.textContent || "").trim().toLowerCase().includes("account"));
        if (accountCard) {
          triggerFullClick(accountCard);
          console.log("Đã click chọn Accounts (fallback text)! Chờ 3s để form render...");
          if (!(await smartDelay(3000, runId))) return false;
        } else {
          console.warn("Không tìm thấy nút chọn Accounts!");
        }
      }
    }

    // 5. Chờ form tạo offer (app-account) hiển thị
    console.log("Đang chờ form tạo offer (app-account) hiển thị...");
    const formReady = await waitForElement('app-account, nz-select[formcontrolname="serverId"]', 20000);
    if (formReady) {
      console.log("Form tạo offer đã xuất hiện! Chờ 2s để các component dropdown và validator sẵn sàng...");
      if (!(await smartDelay(2000, runId))) return false;
    }
    return !!formReady;
  }

  // ==========================================
  // 9. LOGIC ĐIỀN FORM TỰ ĐỘNG (OFFER FORM)
  // ==========================================
  async function runAutoFillForm(parsed, account, config) {
    const currentSheetId = account.sheetId || "";
    const currentCustomPrice = account.customPrice || "";
    const currentCustomTitle = account.customTitle || "";

    console.log("Bắt đầu điền thông tin offer cho:", parsed.username);

    // 1. Server => Chọn Main Server (hoặc cấu hình)
    const serverName = config.serverName || "Main Server";
    await selectNzDropdown('nz-select[formcontrolname="serverId"]', serverName);

    // 2. Price
    let finalPrice = "";
    if (currentCustomPrice && !isNaN(parseFloat(currentCustomPrice))) {
      finalPrice = Number(parseFloat(currentCustomPrice).toFixed(2)).toString();
      console.log(`Đã sử dụng Custom Price từ input: ${finalPrice} cho ${parsed.username} (thay vì giá tự tính)`);
    } else {
      finalPrice = calculatePrice(parsed.title, parsed.data);
      console.log(`Đã tính toán Price theo công thức: ${finalPrice} cho ${parsed.username}`);
    }

    const priceInput = document.querySelector(
      'nz-input-number[formcontrolname="price"] input, input#price, .game-price input.ant-input-number-input'
    );
    if (priceInput) {
      setNativeValue(priceInput, finalPrice);
      console.log("Đã điền Price:", finalPrice);
    } else {
      console.warn("Không tìm thấy ô nhập Price");
    }

    // 3. After-Sale Protection
    const protection = config.aftersaleProtection || "None";
    await selectRadioInGroup('nz-radio-group[formcontrolname="sellerAftersaleProtection"]', protection);

    // 4. Delivery => Đảm bảo tab Automatic Delivery được chọn
    const autoBtn = document.querySelector(".autoBtn") || Array.from(document.querySelectorAll("ul[ngbnav] button")).find((b) => b.textContent.includes("Automatic"));
    if (autoBtn && !autoBtn.classList.contains("active")) {
      autoBtn.click();
      await delay(300);
    }

    // 5. Login information => Standard ID
    const standardIdRadio = document.querySelector('nz-radio-group label[nzvalue="normal"]') || Array.from(document.querySelectorAll("nz-radio-group label")).find((l) => l.textContent.includes("Standard ID"));
    if (standardIdRadio && !standardIdRadio.classList.contains("ant-radio-wrapper-checked")) {
      const rInput = standardIdRadio.querySelector('input[type="radio"]') || standardIdRadio;
      rInput.click();
      await delay(150);
    }

    const loginInput = document.querySelector('input#loginName, input[formcontrolname="loginName"]');
    if (loginInput) setNativeValue(loginInput, parsed.username);

    const retypeLoginInput = document.querySelector('input#retypeLoginName, input[formcontrolname="retypeLoginName"]');
    if (retypeLoginInput) setNativeValue(retypeLoginInput, parsed.username);

    const defaultPass = config.defaultPassword || "Teamtoi273@";
    const passwordInput = document.querySelector('input#password, input[formcontrolname="password"]');
    if (passwordInput) setNativeValue(passwordInput, defaultPass);

    const retypePassInput = document.querySelector('input#retypePassword, input[formcontrolname="retypePassword"]');
    if (retypePassInput) setNativeValue(retypePassInput, defaultPass);

    const charInput = document.querySelector('input#characterName, input[formcontrolname="characterName"]');
    if (charInput) {
      const charVal = config.characterName || "Something";
      setNativeValue(charInput, charVal);
      console.log("Đã điền Character name:", charVal);
    }

    // 6. Game Account Registration Information
    const reg = config.regInfo || {};
    const firstNameInput = document.querySelector('input#firstName, input[formcontrolname="firstName"]');
    if (firstNameInput) setNativeValue(firstNameInput, reg.firstName || "Tra");

    const lastNameInput = document.querySelector('input#lastName, input[formcontrolname="lastName"]');
    if (lastNameInput) setNativeValue(lastNameInput, reg.lastName || "Tran");

    const phoneInput = document.querySelector('input#phone, input[formcontrolname="phone"]');
    if (phoneInput) setNativeValue(phoneInput, reg.phone || "0358755918");

    const emailInput = document.querySelector('input#email, input[formcontrolname="email"]');
    if (emailInput) setNativeValue(emailInput, reg.email || "trapkm10@gmail.com");

    const cityInput = document.querySelector('input#city, input[formcontrolname="city"]');
    if (cityInput) setNativeValue(cityInput, reg.city || "Hồ Chí Minh");

    const countryInput = document.querySelector('input#country, input[formcontrolname="country"]');
    if (countryInput) setNativeValue(countryInput, reg.country || "Vietnam");

    const isSameCheckbox = document.querySelector('p[formcontrolname="isInfoSame"] input[type="checkbox"], input[formcontrolname="isInfoSame"]');
    if (isSameCheckbox && !isSameCheckbox.checked) {
      isSameCheckbox.click();
      isSameCheckbox.dispatchEvent(new Event("change", { bubbles: true }));
      await delay(200);
    }

    const phone2 = document.querySelector("input#phone2");
    if (phone2) setNativeValue(phone2, reg.phone || "0358755918");
    const email2 = document.querySelector("input#email2");
    if (email2) setNativeValue(email2, reg.email || "trapkm10@gmail.com");
    const city2 = document.querySelector("input#city2");
    if (city2) setNativeValue(city2, reg.city || "Hồ Chí Minh");
    const country2 = document.querySelector("input#country2");
    if (country2) setNativeValue(country2, reg.country || "Vietnam");

    // 7. Security Question Choice => Chọn Yes
    await selectRadioInGroup('nz-radio-group[formcontrolname="choose5"], nz-radio-group#choose5', "Yes");

    // Extra instruction: Để trống
    const instructionTextarea = document.querySelector('textarea#instruction, textarea[formcontrolname="instruction"]');
    if (instructionTextarea) {
      setNativeValue(instructionTextarea, config.extraInstruction || "");
    }

    // 8. Title
    const titleInput = document.querySelector('input[formcontrolname="title"]');
    if (titleInput) {
      let finalTitle = "";
      if (currentCustomTitle) {
        finalTitle = currentCustomTitle;
        console.log("Đã sử dụng Custom Title thủ công:", finalTitle);
      } else {
        finalTitle = parsed.title;
        if (currentSheetId) {
          finalTitle = `#${currentSheetId} ${parsed.title}`;
        }
        console.log("Đã sử dụng Title mặc định tự ghép:", finalTitle);
      }

      if (finalTitle.length > 150) {
        finalTitle = finalTitle.substring(0, 150);
      }
      setNativeValue(titleInput, finalTitle);
      console.log("Đã điền Title:", finalTitle);
    }

    // 9. Cover Image: Tuyệt đối để trống
    console.log("Cover Image: Để trống hoàn toàn, đảm bảo không upload...");
    try {
      const coverInput = document.querySelector("app-image-upload input[type='file']");
      if (coverInput) coverInput.value = "";
      const coverDeleteBtns = Array.from(document.querySelectorAll(
        "app-image-upload .delete-btn, app-image-upload .anticon-delete, app-image-upload .ant-upload-list-item-card-actions, app-image-upload button.close, app-image-upload .icon-delete, app-image-upload .btn-danger, app-image-upload [nz-icon='delete']"
      ));
      coverDeleteBtns.forEach((btn) => {
        try { btn.click(); } catch (e) {}
      });
    } catch (e) {}

    // 10. Description: Xử lý hình ảnh (part_0.jpg -> part_5.jpg) & điền nội dung Description
    console.log("Đang xử lý hình ảnh (part_0.jpg -> part_5.jpg) và tạo nội dung Description...");
    const descriptionHtml = await buildDescriptionHtml(parsed.username, config);
    setTinyMCEContent(descriptionHtml);
    console.log("Đã điền xong Description kèm hình ảnh vào TinyMCE!");

    closeGalleryModal();
    await delay(300);

    try {
      const coverInput = document.querySelector("app-image-upload input[type='file']");
      if (coverInput && coverInput.value) coverInput.value = "";
      const coverDeleteBtns = Array.from(document.querySelectorAll(
        "app-image-upload .delete-btn, app-image-upload .anticon-delete, app-image-upload button.close, app-image-upload .icon-delete, app-image-upload .btn-danger"
      ));
      coverDeleteBtns.forEach((btn) => {
        try { btn.click(); } catch (e) {}
      });
    } catch (e) {}

    // 11. Offer duration
    const duration = config.offerDuration || "30 Days";
    await selectRadioInGroup('nz-radio-group[formcontrolname="offerDuration"]', duration);

    // 12. Agreement checkbox
    const agreeCheck = document.querySelector('p[formcontrolname="agreeCheck"] input[type="checkbox"], input[formcontrolname="agreeCheck"]');
    if (agreeCheck && !agreeCheck.checked) {
      agreeCheck.click();
      agreeCheck.dispatchEvent(new Event("change", { bubbles: true }));
      await delay(150);
    }
  }

  // ==========================================
  // 10. VÒNG LẶP AUTOMATION CHÍNH (TỰ PHỤC HỒI SAU RELOAD)
  // ==========================================
  async function runAutomationLoop(runId) {
    if (isLoopRunning && activeRunId === runId) {
      console.log("[PlayerAuctions Auto] Vòng lặp đang chạy cho runId này, bỏ qua lần gọi trùng.");
      return;
    }

    // Nếu có vòng lặp cũ với runId khác đang thoát, chờ tối đa 3s
    let waitOld = 0;
    while (isLoopRunning && waitOld < 3000) {
      await delay(200);
      waitOld += 200;
    }
    if (isLoopRunning) return;

    isLoopRunning = true;
    activeRunId = runId;
    stopRequested = false;

    try {
      let state = await getState();
      if (!state || state.status !== "running" || state.runId !== runId) {
        return;
      }

      // Xử lý khôi phục nếu trang vừa reload ngay lúc đang submit
      if (state.stage === "submitting") {
        console.log("[PlayerAuctions Auto] Khôi phục sau reload ở giai đoạn submitting -> Kiểm tra trang thành công...");
        const postSubmitEl = await waitForElement("app-success, .created-offer, app-active-offers, app-index, app-account", 10000);
        const isSuccess = !!(
          document.querySelector("app-success, .created-offer, app-active-offers") ||
          (window.location.pathname.includes("/offers") && !window.location.pathname.includes("/creation"))
        );

        if (isSuccess) {
          const doneAcc = state.accounts[state.currentIndex];
          console.log(`=> [Sau reload] Xác nhận đã tạo thành công offer cho: ${doneAcc ? doneAcc.username : state.currentIndex}!`);
          const nextIndex = state.currentIndex + 1;
          if (nextIndex >= state.accounts.length) {
            await clearState();
            console.log("HOÀN THÀNH TẤT CẢ ACCOUNTS TRÊN PLAYERAUCTIONS!");
            alert("Đã hoàn thành chạy auto tạo offer cho tất cả accounts trên PlayerAuctions!");
            return;
          }
          const jitterMs = Math.floor(Math.random() * 4000) + 2000;
          const totalDelayMs = (state.config.delayBetweenAccountsMs || 10000) + jitterMs;
          state = await saveState({
            currentIndex: nextIndex,
            stage: "waiting_next",
            waitUntil: Date.now() + 3000 + totalDelayMs
          });
        } else {
          console.warn("[PlayerAuctions Auto] Reload bất thường lúc đang submit (không thấy trang thành công). Dừng để tránh tạo trùng offer!", postSubmitEl);
          await clearState();
          alert("Cảnh báo: Trang web tải lại trong lúc submit. Extension đã tự dừng để tránh tạo trùng offer!");
          return;
        }
      }

      // Vòng lặp xử lý từng tài khoản còn lại trong hàng đợi
      while (true) {
        state = await getState();
        if (!state || state.status !== "running" || state.runId !== runId || stopRequested) {
          console.log("[PlayerAuctions Auto] Đã dừng tiến trình tự động.");
          break;
        }

        // Nếu đang trong giai đoạn nghỉ giữa 2 acc -> chờ nốt thời gian còn lại
        if (state.stage === "waiting_next") {
          const remainingMs = (state.waitUntil || 0) - Date.now();
          if (remainingMs > 0) {
            console.log(`Đang chờ nốt ${(remainingMs / 1000).toFixed(1)}s trước khi chạy account tiếp theo...`);
            if (!(await smartDelay(remainingMs, runId))) break;
          }
          state = await saveState({ stage: "ready", waitUntil: 0 });
        }

        const accountsInput = state.accounts || [];
        const config = state.config || {};
        const i = state.currentIndex || 0;

        if (i >= accountsInput.length) {
          await clearState();
          console.log("HOÀN THÀNH TẤT CẢ ACCOUNTS TRÊN PLAYERAUCTIONS!");
          alert("Đã hoàn thành chạy auto tạo offer cho tất cả accounts trên PlayerAuctions!");
          break;
        }

        const account = accountsInput[i];
        const usernameInput = account.username;

        console.log(`\n========================================`);
        console.log(`Đang xử lý account ${i + 1}/${accountsInput.length}: ${usernameInput} (ID: ${account.sheetId || "N/A"}${account.customPrice ? ` | Price: $${account.customPrice}` : ""}${account.customTitle ? " | Custom Title" : ""})`);
        console.log(`========================================`);

        // 1. Tải extension.txt từ local server 8080
        const url = `http://localhost:8080/${encodeURIComponent(usernameInput)}/extension.txt`;
        let rawText = "";
        try {
          const res = await fetch(url);
          if (!res.ok) {
            console.error("Lỗi: Không tìm thấy extension.txt cho username: " + usernameInput);
            await saveState({ currentIndex: i + 1, stage: "ready", waitUntil: 0 });
            continue;
          }
          rawText = await res.text();
        } catch (e) {
          console.error("Lỗi kết nối tới local server (8080): " + e.message);
          await clearState();
          alert("Lỗi kết nối tới local server (8080): " + e.message + "\nHãy đảm bảo server đang chạy tại port 8080.");
          break;
        }

        const parsed = parseData(rawText);
        if (!parsed) {
          console.error("Không parse được dữ liệu cho username:", usernameInput);
          await saveState({ currentIndex: i + 1, stage: "ready", waitUntil: 0 });
          continue;
        }

        // 2. Điều hướng qua các bước: Create Offer -> Game (Pokémon Go) -> Product (Accounts)
        const navResult = await executeNavigationFlow(runId);
        if (navResult === "NAVIGATING") {
          // Đang reload sang /offers/creation, giữ nguyên storage để trang mới tự động resume!
          return;
        }
        if (!(await isRunStillActive(runId))) break;

        if (!navResult) {
          console.error("Không sẵn sàng form tạo offer cho:", usernameInput);
          await clearState();
          alert(`LỖI: Không mở được form tạo offer cho tài khoản: ${usernameInput}`);
          break;
        }

        if (!(await smartDelay(500, runId))) break;

        // 3. Điền toàn bộ thông tin form
        await runAutoFillForm(parsed, account, config);
        if (!(await isRunStillActive(runId))) break;

        // 4. Chờ TinyMCE và form cập nhật
        const renderMs = config.delayRenderMs || 4000;
        console.log(`Đang chờ ${renderMs / 1000}s để form xác nhận hợp lệ...`);
        if (!(await smartDelay(renderMs, runId))) break;

        // 5. Nhấn nút "CREATE NEW OFFER"
        let submitBtn = document.querySelector('button[type="submit"].ant-btn-primary') || document.querySelector('button[type="submit"]');
        if (!submitBtn) {
          const allBtns = Array.from(document.querySelectorAll("button"));
          submitBtn = allBtns.find((b) => b.textContent.includes("CREATE NEW OFFER"));
        }

        if (submitBtn) {
          // Đánh dấu đang submit vào storage trước khi bấm
          await saveState({ stage: "submitting" });
          submitBtn.click();
          console.log("Đã click nút CREATE NEW OFFER cho:", usernameInput);

          // 6. Chờ website xử lý và hiển thị thông báo thành công (app-success) hoặc quay về danh sách Offers
          let isSuccessReturn = false;
          let waitTime = config.waitSuccessTimeoutMs || 35000;
          let interval = 1000;
          let elapsed = 0;

          while (elapsed < waitTime) {
            if (!(await smartDelay(interval, runId))) {
              isSuccessReturn = false;
              break;
            }
            elapsed += interval;

            const appSuccess = document.querySelector("app-success, .created-offer");
            const successCreateNewBtn = document.querySelector('app-success a[routerlink="/offers/creation"], app-success a[href="/offers/creation"]');
            const activeOffersHeader = document.querySelector("app-active-offers");
            const isUrlOffers = window.location.pathname.includes("/offers") && !window.location.pathname.includes("/creation");

            if (appSuccess || successCreateNewBtn || activeOffersHeader || isUrlOffers) {
              isSuccessReturn = true;
              break;
            }
          }

          if (!(await isRunStillActive(runId))) break;

          if (isSuccessReturn) {
            console.log(`=> Tạo thành công offer cho: ${usernameInput}!`);
            const nextIndex = i + 1;

            if (nextIndex >= accountsInput.length) {
              await clearState();
              console.log("HOÀN THÀNH TẤT CẢ ACCOUNTS TRÊN PLAYERAUCTIONS!");
              alert("Đã hoàn thành chạy auto tạo offer cho tất cả accounts trên PlayerAuctions!");
              break;
            }

            // Lưu ngay currentIndex = nextIndex trước khi nghỉ để tuyệt đối không tạo lại acc cũ
            const jitterMs = Math.floor(Math.random() * 4000) + 2000;
            const totalDelayMs = (config.delayBetweenAccountsMs || 10000) + jitterMs;
            const waitTotalMs = 3000 + totalDelayMs;

            await saveState({
              currentIndex: nextIndex,
              stage: "waiting_next",
              waitUntil: Date.now() + waitTotalMs
            });

            console.log(`Chờ 3s ghi nhận trạng thái + nghỉ ${(totalDelayMs / 1000).toFixed(1)}s (bao gồm ${(jitterMs / 1000).toFixed(1)}s ngẫu nhiên) trước khi sang acc tiếp theo...`);
            if (!(await smartDelay(waitTotalMs, runId))) break;

            await saveState({ stage: "ready", waitUntil: 0 });
          } else {
            console.warn(`Quá thời gian chờ phản hồi sau khi tạo offer cho: ${usernameInput}`);
            const confirmContinue = confirm(`Quá thời gian chờ phản hồi cho account: ${usernameInput}.\nBạn có muốn tiếp tục chạy tài khoản kế tiếp không?`);
            if (!confirmContinue) {
              await clearState();
              break;
            }
            await saveState({ currentIndex: i + 1, stage: "ready", waitUntil: 0 });
          }
        } else {
          console.error("Không tìm thấy nút CREATE NEW OFFER cho:", usernameInput);
          await clearState();
          alert(`LỖI: Không tìm thấy nút submit offer cho: ${usernameInput}`);
          break;
        }
      }
    } catch (err) {
      console.error("[PlayerAuctions Auto] Lỗi không mong muốn trong vòng lặp:", err);
      await clearState();
    } finally {
      isLoopRunning = false;
      activeRunId = null;
    }
  }

  // ==========================================
  // 11. LẮNG NGHE LỆNH TỪ POPUP & TỰ ĐỘNG RESUME SAU KHI RELOAD TRANG
  // ==========================================
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg) return;

    if (msg.action === "PING_PA_CONTENT") {
      sendResponse({ ok: true, running: isLoopRunning });
      return true;
    }

    if (msg.action === "START_PA_AUTOMATION") {
      stopRequested = false;
      sendResponse({ ok: true });
      runAutomationLoop(msg.runId);
      return true;
    }

    if (msg.action === "STOP_PA_AUTOMATION") {
      stopRequested = true;
      clearState().then(() => {
        console.log("[PlayerAuctions Auto] Đã nhận lệnh DỪNG từ popup.");
      });
      sendResponse({ ok: true });
      return true;
    }
  });

  // Lắng nghe thay đổi storage để phản ứng ngay nếu bấm Stop từ popup
  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local" && changes[STORAGE_KEY]) {
        const newVal = changes[STORAGE_KEY].newValue;
        if (!newVal || newVal.status !== "running") {
          stopRequested = true;
        }
      }
    });
  } catch (e) {}

  // Tự động kiểm tra và tiếp tục chạy khi trang member.playerauctions.com vừa load / reload xong
  (async function checkAndAutoResume() {
    if (!window.location.hostname.includes("member.playerauctions.com")) return;

    const state = await getState();
    if (!state || state.status !== "running") return;

    // Kiểm tra state quá hạn (> 15 phút)
    if (Date.now() - (state.updatedAt || 0) > STALE_TIMEOUT_MS) {
      console.log("[PlayerAuctions Auto] Trạng thái cũ đã hết hạn (>15 phút), tự động xóa.");
      await clearState();
      return;
    }

    const total = (state.accounts || []).length;
    const idx = state.currentIndex || 0;
    if (idx >= total) {
      await clearState();
      return;
    }

    console.log(
      `%c[PlayerAuctions Auto] Phát hiện tiến trình đang chạy sau khi tải trang -> Tự động tiếp tục account ${idx + 1}/${total}: ${state.accounts[idx].username}!`,
      "color: #0284c7; font-weight: bold; font-size: 13px;"
    );

    // Chờ 1.5s cho Angular bootstrap xong trên trang mới
    await delay(1500);
    runAutomationLoop(state.runId);
  })();
})();
