// ==========================================
// THÔNG SỐ CẤU HÌNH MẶC ĐỊNH CHO PLAYERAUCTIONS
// ==========================================
const DEFAULT_CONFIG = {
  delayRenderMs: 4000,             // Thời gian chờ TinyMCE render và form cập nhật
  delayBetweenAccountsMs: 10000,   // Thời gian nghỉ giữa các account để tránh bot (10s)
  waitSuccessTimeoutMs: 35000,     // Thời gian tối đa chờ trang web tạo offer thành công (35s)
  serverName: "Main Server",       // Server mặc định cho Pokémon Go
  aftersaleProtection: "None",     // "None", "7 Days", "14 Days", "30 Days"
  offerDuration: "30 Days",        // "3 Days", "7 Days", "14 Days", "30 Days"
  defaultPassword: "Teamtoi273@",  // Mật khẩu giao tài khoản
  characterName: "Something",      // Character name
  regInfo: {
    firstName: "Tra",
    lastName: "Tran",
    phone: "0358755918",
    email: "trapkm10@gmail.com",
    city: "Hồ Chí Minh",
    country: "Vietnam"
  },
  extraInstruction: "",            // Để trống theo yêu cầu
  imageMethod: "gallery"           // "gallery" (Upload lên Gallery CDN) hoặc "base64" (nhúng Base64 trực tiếp)
};

// UI Toggles & Event Listeners
document.addEventListener("DOMContentLoaded", () => {
  const toggleBtn = document.getElementById("settingsToggle");
  const panel = document.getElementById("settingsPanel");
  const icon = document.getElementById("toggleIcon");

  if (toggleBtn && panel) {
    toggleBtn.addEventListener("click", () => {
      const isOpen = panel.classList.toggle("open");
      icon.textContent = isOpen ? "▲" : "▼";
    });
  }
});

document.getElementById("fillBtn").addEventListener("click", async () => {
  let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let inputValue = document.getElementById("dataInput").value.trim();

  if (!inputValue) {
    alert("Vui lòng dán danh sách tài khoản vào ô text!");
    return;
  }

  // Thu thập cấu hình từ giao diện popup
  const config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));

  const cfgChar = document.getElementById("cfgCharacterName");
  if (cfgChar && cfgChar.value.trim()) config.characterName = cfgChar.value.trim();

  const cfgFirst = document.getElementById("cfgFirstName");
  if (cfgFirst && cfgFirst.value.trim()) config.regInfo.firstName = cfgFirst.value.trim();

  const cfgLast = document.getElementById("cfgLastName");
  if (cfgLast && cfgLast.value.trim()) config.regInfo.lastName = cfgLast.value.trim();

  const cfgPhone = document.getElementById("cfgPhone");
  if (cfgPhone && cfgPhone.value.trim()) config.regInfo.phone = cfgPhone.value.trim();

  const cfgEmail = document.getElementById("cfgEmail");
  if (cfgEmail && cfgEmail.value.trim()) config.regInfo.email = cfgEmail.value.trim();

  const cfgCity = document.getElementById("cfgCity");
  if (cfgCity && cfgCity.value.trim()) config.regInfo.city = cfgCity.value.trim();

  const cfgCountry = document.getElementById("cfgCountry");
  if (cfgCountry && cfgCountry.value.trim()) config.regInfo.country = cfgCountry.value.trim();

  const cfgPass = document.getElementById("cfgPassword");
  if (cfgPass && cfgPass.value.trim()) config.defaultPassword = cfgPass.value.trim();

  const cfgServer = document.getElementById("cfgServer");
  if (cfgServer && cfgServer.value.trim()) config.serverName = cfgServer.value.trim();

  const cfgProt = document.getElementById("cfgProtection");
  if (cfgProt && cfgProt.value) config.aftersaleProtection = cfgProt.value;

  const cfgDur = document.getElementById("cfgDuration");
  if (cfgDur && cfgDur.value) config.offerDuration = cfgDur.value;

  const cfgImgMethod = document.getElementById("cfgImageMethod");
  if (cfgImgMethod && cfgImgMethod.value) config.imageMethod = cfgImgMethod.value;

  const cfgDelayRen = document.getElementById("cfgDelayRender");
  if (cfgDelayRen && cfgDelayRen.value) config.delayRenderMs = (parseInt(cfgDelayRen.value, 10) || 3) * 1000;

  const cfgDelayAcc = document.getElementById("cfgDelayAcc");
  if (cfgDelayAcc && cfgDelayAcc.value) config.delayBetweenAccountsMs = (parseInt(cfgDelayAcc.value, 10) || 8) * 1000;

  let lines = inputValue.split("\n").map(l => l.trim()).filter(l => l !== "");
  let accounts = [];

  for (let line of lines) {
    let parts = line.split("|").map(p => p.trim());
    let sheetId = "";
    let username = "";
    let customPrice = "";
    let customTitle = "";

    if (parts.length >= 3) {
      // Dạng 3 phần: [sheetId HOẶC customTitle] | username | price
      // Ví dụ 1: 4428|david34815p|18.9
      // Ví dụ 2: #4428 Level 70, 380 Pokemon, 129 Shiny...|david34815p|18.9
      const firstPart = parts[0];
      username = parts[1];
      customPrice = parts[2].replace("$", "").trim();

      if (firstPart.includes(" ")) {
        // Có khoảng trắng -> là Custom Title hoàn chỉnh do người dùng nhập thủ công
        customTitle = firstPart;
        const m = firstPart.match(/^#?(\d+)/);
        if (m) sheetId = m[1].padStart(4, "0");
      } else {
        // Không có khoảng trắng -> là ID thuần túy để tự động ghép title
        sheetId = firstPart.replace(/^#/, "");
        if (/^\d+$/.test(sheetId)) {
          sheetId = sheetId.padStart(4, "0");
        }
      }
    } else if (parts.length === 2) {
      // Dạng 2 phần: [sheetId HOẶC customTitle] | username
      // Ví dụ 1: 4428|david34815p
      // Ví dụ 2: #4428 Level 70, 380 Pokemon, 129 Shiny...|david34815p
      const firstPart = parts[0];
      username = parts[1];

      if (firstPart.includes(" ")) {
        customTitle = firstPart;
        const m = firstPart.match(/^#?(\d+)/);
        if (m) sheetId = m[1].padStart(4, "0");
      } else {
        sheetId = firstPart.replace(/^#/, "");
        if (/^\d+$/.test(sheetId)) {
          sheetId = sheetId.padStart(4, "0");
        }
      }
    } else {
      username = line;
    }
    accounts.push({ username, sheetId, customPrice, customTitle });
  }

  const statusBox = document.getElementById("statusBox");
  if (statusBox) {
    statusBox.style.display = "block";
    statusBox.textContent = `Đang bắt đầu chạy cho ${accounts.length} account(s)...`;
  }

  // Đảm bảo Main World Bridge đã được nạp vào tab
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      files: ["main_world.js"],
    });
  } catch (err) {
    console.warn("Lưu ý khi inject main_world.js:", err);
  }

  // Chạy automation script
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: runPlayerAuctionsAutomation,
    args: [accounts, config],
  });

  setTimeout(() => {
    window.close();
  }, 1000);
});

// =========================================================================
// HÀM AUTOMATION ĐƯỢC INJECT VÀO TRANG PLAYERAUCTIONS.COM
// =========================================================================
function runPlayerAuctionsAutomation(accountsInput, config) {
  let parsed = null;
  let currentSheetId = "";
  let currentCustomPrice = "";
  let currentCustomTitle = "";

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
  // 2. CÔNG CỤ HỖ TRỢ AUTOMATION (WAIT, DELAY, NATIVE INPUT)
  // ==========================================
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));

  const waitForElement = (selector, timeout = 10000) => {
    return new Promise((resolve) => {
      const el = document.querySelector(selector);
      if (el) return resolve(el);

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

    // Làm tròn 1 chữ số thập phân rồi format toFixed(2)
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
      trigger.click(); // Đóng lại dropdown nếu chưa đóng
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

  // Tải tuần tự các file part_0.jpg đến part_5.jpg từ localhost:8080
  async function loadAccountImages(username) {
    const images = [];

    // Quét tuần tự từ part_0.jpg đến part_5.jpg theo yêu cầu của người dùng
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
    // 1. Tìm chính xác bên trong #cardDetails hoặc .gallery-container
    const cardDetails = document.querySelector("#cardDetails, .gallery-container");
    if (cardDetails) {
      const input = cardDetails.querySelector('input[type="file"]');
      if (input && !input.closest("app-image-upload")) return input;
    }

    // 2. Tìm trong modal content chứa #cardDetails
    const modalContent = document.querySelector(".ant-modal-content");
    if (modalContent) {
      const input = modalContent.querySelector('input[type="file"]');
      if (input && !input.closest("app-image-upload")) return input;
    }

    // 3. Quét tất cả input[type="file"] và LOẠI TRỪ TUYỆT ĐỐI app-image-upload (Cover Image)
    const allInputs = Array.from(document.querySelectorAll('input[type="file"]'));
    const target = allInputs.find((inp) => {
      // Bỏ qua mọi thẻ input thuộc Cover Image
      if (inp.closest("app-image-upload") || inp.closest(".file-upload") || inp.closest(".card-btn-upload")) {
        return false;
      }
      return inp.closest("#cardDetails") || inp.closest(".gallery-container") || inp.hasAttribute("multiple");
    });

    return target || null;
  }

  // Chuyển Blob sang Data URL (Base64)
  function blobToDataUrl(blob) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  }

  // Phương án 1: Tự động tải file qua Gallery Modal của PlayerAuctions để lưu trên Azure CDN
  // QUAN TRỌNG: Phải upload TUẦN TỰ TỪNG ẢNH (one-by-one) vì Angular component chỉ nhận event.target.files[0]
  async function uploadImagesViaGallery(imageItems) {
    if (!imageItems || imageItems.length === 0) return [];

    console.log(`Bắt đầu quy trình Upload qua Gallery PlayerAuctions cho ${imageItems.length} ảnh (tuần tự từng ảnh part_0..part_5)...`);

    // 1. Tìm nút "Image Upload" trên TinyMCE toolbar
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

    // Click nút Image Upload để mở popup gallery
    uploadBtn.click();
    await delay(700);

    // 2. Chờ modal #cardDetails mở ra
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

    // 3. Upload tuần tự từng ảnh
    const uploadedUrls = [];

    for (let idx = 0; idx < imageItems.length; idx++) {
      const item = imageItems[idx];
      console.log(`\n--- [Gallery Upload ${idx + 1}/${imageItems.length}]: Bắt đầu tải lên ${item.name}... ---`);

      // Ghi nhận tất cả URLs đã có trong gallery ngay trước khi nạp file này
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

      // Gửi message sang MAIN WORLD để gán file đơn lẻ vào input[type=file]
      window.postMessage(
        {
          source: "PA_EXTENSION",
          action: "UPLOAD_SINGLE_IMAGE",
          image: { name: item.name, dataUrl: dataUrl }
        },
        "*"
      );

      // Dự phòng thực hiện thêm ở ngữ cảnh hiện tại (sử dụng getGalleryFileInput để KHÔNG chạm vào Cover Image)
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

      // Theo dõi ảnh mới xuất hiện trong gallery (tối đa 25 giây cho mỗi ảnh)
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

      // Nghỉ 800ms giữa 2 ảnh để Angular/CDN ổn định hoàn toàn
      await delay(800);
    }

    console.log(`Đã hoàn tất vòng lặp upload gallery. Tổng link CDN thu thập được: ${uploadedUrls.length}/${imageItems.length}`);

    // 4. Đóng modal gallery
    closeGalleryModal();
    await delay(500);

    return uploadedUrls;
  }

  // Đóng modal gallery triệt để (Ng-Zorro Ant Modal)
  function closeGalleryModal() {
    console.log("Đang kích hoạt quy trình đóng popup Insert Image (Ng-Zorro Modal)...");

    // 1. Gửi message sang Main World Bridge để gọi trực tiếp
    try {
      window.postMessage(
        {
          source: "PA_EXTENSION",
          action: "CLOSE_GALLERY_MODAL",
        },
        "*"
      );
    } catch (e) {}

    function triggerFullClick(el) {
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

    // 2. Tìm chính xác nút Close từ cấu trúc HTML Ng-Zorro do người dùng cung cấp:
    // <button aria-label="Close" nz-modal-close="" class="ant-modal-close ng-tns-c2116847144-102 ng-star-inserted" style="">
    //   <span class="ant-modal-close-x">
    //     <span nz-icon="" class="anticon ant-modal-close-icon anticon-close ng-star-inserted">
    //       <svg ...>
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
          triggerFullClick(target);
          console.log(`Đã click nút close trong modalContent: [${sel}]`);
        }
      }
    }

    for (const sel of closeSelectors) {
      const targets = Array.from(document.querySelectorAll(sel));
      for (const target of targets) {
        triggerFullClick(target);
      }
    }

    // 3. Dispatch phím Escape trên document và window (Ng-Zorro nzKeyboard)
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

    // 4. Click vào background overlay .ant-modal-wrap (nzMaskClosable)
    const wraps = Array.from(document.querySelectorAll(".ant-modal-wrap, .ant-modal-mask, .cdk-overlay-backdrop"));
    for (const wrap of wraps) {
      triggerFullClick(wrap);
    }

    // 5. Cưỡng chế dọn dẹp CDK Overlay nếu modal vẫn còn trên màn hình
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

  // Phương án 2 (Dự phòng / Tuỳ chọn): Nén ảnh bằng canvas sang Base64
  function processImageToBase64(blob) {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxWidth = 1000; // Resize để giảm payload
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

  // Chuẩn bị toàn bộ HTML hình ảnh (Ưu tiên Gallery CDN, fallback sang Base64)
  async function prepareImagesHtml(username, config) {
    const imageItems = await loadAccountImages(username);
    if (imageItems.length === 0) {
      console.warn(`Không tìm thấy ảnh nào cho tài khoản: ${username}`);
      return "";
    }

    let finalUrls = [];

    // Ưu tiên Upload qua Gallery CDN nếu không chọn ép Base64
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

    // Fallback sang Base64 nếu chưa có link CDN
    if (finalUrls.length === 0) {
      console.log("Đang nén và chuyển đổi ảnh sang Base64...");
      for (const item of imageItems) {
        const base64 = await processImageToBase64(item.blob);
        if (base64) {
          finalUrls.push(base64);
        }
      }
    }

    // Định dạng HTML hiển thị ảnh căn giữa, viền nhẹ, tự co dãn
    return finalUrls
      .map(
        (src) =>
          `<p style="text-align: center; margin: 15px 0;"><img src="${src}" style="max-width: 100%; height: auto; border: 1px solid #ddd; border-radius: 4px;" /></p>`
      )
      .join("\n");
  }

  // Xây dựng template Description hoàn chỉnh với vị trí chèn ảnh chuẩn xác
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
    // Phương pháp 1: Gửi message sang Main World Bridge để gọi trực tiếp activeEditor API (Không vi phạm CSP)
    try {
      window.postMessage(
        {
          source: "PA_EXTENSION",
          action: "SET_TINYMCE",
          html: htmlContent,
        },
        "*"
      );
    } catch (e) {
      console.warn("Lỗi gửi message SET_TINYMCE:", e);
    }

    // Phương pháp 2: Set trực tiếp vào iframe body
    try {
      const iframe = document.querySelector('app-editor iframe.tox-edit-area__iframe') || document.querySelector('iframe[id*="tinymce"]');
      if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
        iframe.contentDocument.body.innerHTML = htmlContent;
        iframe.contentDocument.body.dispatchEvent(new Event("input", { bubbles: true }));
        iframe.contentDocument.body.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } catch (e) {}

    // Phương pháp 3: Cập nhật textarea dự phòng
    try {
      const textareas = document.querySelectorAll("app-editor textarea");
      textareas.forEach((ta) => {
        ta.value = htmlContent;
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        ta.dispatchEvent(new Event("change", { bubbles: true }));
      });
    } catch (e) {}

    // Phương pháp 4: Ẩn placeholder nếu có
    try {
      const placeholder = document.querySelector(".custom-tinymce-placeholder");
      if (placeholder) placeholder.style.display = "none";
    } catch (e) {}
  }

  // ==========================================
  // 8. ĐIỀU HƯỚNG VÀ CHỌN GAME / PRODUCT
  // ==========================================
  async function executeNavigationFlow() {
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

    // Hàm click chuyên biệt cho item trong ngb-typeahead-window (TUYỆT ĐỐI KHÔNG GỌI el.focus() vì làm input blur)
    function clickTypeaheadOption(el) {
      if (!el) return;
      try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
      const eventOpts = { bubbles: true, cancelable: true, view: window };
      try { el.dispatchEvent(new MouseEvent("mouseenter", eventOpts)); } catch (e) {}
      try { el.dispatchEvent(new PointerEvent("pointerdown", eventOpts)); } catch (e) {}
      try { el.dispatchEvent(new MouseEvent("mousedown", eventOpts)); } catch (e) {}
      try { el.dispatchEvent(new PointerEvent("pointerup", eventOpts)); } catch (e) {}
      try { el.dispatchEvent(new MouseEvent("mouseup", eventOpts)); } catch (e) {}
      try { el.dispatchEvent(new MouseEvent("click", eventOpts)); } catch (e) {}
      try { el.click(); } catch (e) {}

      // Click thêm vào thẻ ngb-highlight bên trong
      const hl = el.querySelector("ngb-highlight");
      if (hl) {
        try { hl.dispatchEvent(new MouseEvent("click", eventOpts)); } catch (e) {}
        try { hl.click(); } catch (e) {}
      }

      // Gửi message cho Main World Bridge thực thi thêm cú click trong Main Context
      try {
        window.postMessage({ source: "PA_EXTENSION", action: "SELECT_GAME", gameName: "pokemon go" }, "*");
      } catch (e) {}
    }

    // Hàm tìm kiếm button Pokémon Go trong dropdown
    function findPokemonGoOption() {
      const options = Array.from(document.querySelectorAll(
        "ngb-typeahead-window button, ngb-typeahead-window .dropdown-item, .dropdown-menu .dropdown-item, button[id*='ngb-typeahead']"
      ));

      // 1. Ưu tiên khớp CHÍNH XÁC "Pokémon Go"
      let btn = options.find((opt) => {
        const txt = (opt.textContent || "").toLowerCase().replace(/é/g, "e").trim();
        return txt === "pokemon go";
      });

      // 2. Dự phòng tìm mục chứa "pokemon" và "go" nhưng loại trừ các game khác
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

    // 1. Trường hợp 1: Đang ở màn hình app-success (kết quả tạo offer thành công từ account trước đó)
    const appSuccess = document.querySelector("app-success");
    if (appSuccess) {
      console.log("Phát hiện màn hình app-success (Offer trước tạo thành công) -> Chờ 2s trước khi chuyển sang acc tiếp theo...");
      await delay(2000);

      console.log("Đang tìm nút 'CREATE NEW OFFER' trên app-success...");
      let createNewBtn = appSuccess.querySelector('a[routerlink="/offers/creation"], a[href="/offers/creation"]');
      if (!createNewBtn) {
        const allLinks = Array.from(appSuccess.querySelectorAll("a, button"));
        createNewBtn = allLinks.find((el) => (el.textContent || "").trim().toUpperCase().includes("CREATE NEW OFFER"));
      }

      if (createNewBtn) {
        console.log("Đã click nút 'CREATE NEW OFFER' trên app-success!");
        triggerFullClick(createNewBtn);
      }

      // Chờ app-index hoặc ô tìm game typeahead xuất hiện (chờ tối đa 12s)
      let gameReady = await waitForElement('app-index, input#typeahead-focus, input[placeholder="Select a game..."]', 12000);

      // Dự phòng: Nếu vẫn còn ở app-success (chưa chuyển view), thử click "Create New Offer" ở menu thanh bên trái
      if (!gameReady && document.querySelector("app-success")) {
        console.log("Chưa chuyển trang, đang thử tìm link 'Create New Offer' từ menu thanh điều hướng...");
        const sidebarLink = Array.from(document.querySelectorAll("a")).find(
          (a) => (a.textContent || "").trim().toLowerCase() === "create new offer" && !a.closest("app-success")
        );
        if (sidebarLink) {
          triggerFullClick(sidebarLink);
        } else if (createNewBtn) {
          triggerFullClick(createNewBtn);
        }
        gameReady = await waitForElement('app-index, input#typeahead-focus, input[placeholder="Select a game..."]', 12000);
      }

      // THỜI GIAN CHỜ QUAN TRỌNG: Chờ 3.5s để Angular khởi tạo xong app-index và gọi API getGames
      console.log("Đã chuyển từ app-success sang trang chọn game. Chờ 3.5s để server tải getGames...");
      await delay(3500);
    }

    // 2. Trường hợp 2: Đang ở trang For Sale Offers ban đầu (app-active-offers) -> Nhấn Create Offer
    const activeOffers = document.querySelector("app-active-offers");
    if (activeOffers) {
      console.log("Đang ở app-active-offers -> Chờ 1.5s trước khi bấm Create Offer...");
      await delay(1500);

      let createOfferLink = activeOffers.querySelector('a[routerlink="/offers/creation"], a[href="/offers/creation"]');
      if (!createOfferLink) {
        const allLinks = Array.from(activeOffers.querySelectorAll("a, button"));
        createOfferLink = allLinks.find((el) => (el.textContent || "").trim().toLowerCase().includes("create offer"));
      }
      if (createOfferLink) {
        console.log("Đã tìm thấy nút Create Offer trên app-active-offers -> Clicking...");
        triggerFullClick(createOfferLink);
        await waitForElement('app-index, input#typeahead-focus, input[placeholder="Select a game..."]', 15000);
        console.log("Chờ 3.5s để Angular khởi tạo và API getGames bắt đầu load...");
        await delay(3500);
      }
    }

    // 3. Nếu chưa mở form (app-account), thực hiện chọn game Pokémon Go và Product Accounts trên app-index
    const accountFormAlready = document.querySelector("app-account");
    if (!accountFormAlready) {
      // 3.1 Kiểm tra nếu đã thấy danh mục sản phẩm (Accounts) từ trước thì bấm luôn
      let existingCardAccount = document.querySelector(".card-account, .game-products .card-account");

      if (!existingCardAccount) {
        // Chờ ô tìm kiếm game trên app-index sẵn sàng (tối đa 20s)
        const gameInput = await waitForElement(
          'app-index input#typeahead-focus, input#typeahead-focus, input[placeholder="Select a game..."], .game-search input',
          20000
        );

        if (gameInput) {
          console.log("Đã tìm thấy ô nhập game. Chờ 2.5s để PlayerAuctions tải danh sách games (getGames API)...");
          await delay(2500);

          let selectedGame = false;

          // Kiểm tra nhanh: Nếu ngb-typeahead-window đã mở sẵn trong DOM (như trường hợp Acc 2)
          let quickBtn = findPokemonGoOption();
          if (quickBtn) {
            console.log(`[Dropdown có sẵn]: Đã thấy ngay option [${quickBtn.textContent.trim()}] -> Clicking...`);
            clickTypeaheadOption(quickBtn);
            const pReady = await waitForElement(".game-products, ul.row .card-account", 8000);
            if (pReady) {
              selectedGame = true;
              console.log("Đã kích hoạt thành công danh mục sản phẩm từ quickBtn!");
            }
          }

          if (!selectedGame) {
            const maxGameAttempts = 18; // Thử lại tối đa 18 lần

            for (let attempt = 0; attempt < maxGameAttempts; attempt++) {
              // Kiểm tra nếu danh mục sản phẩm Accounts đã xuất hiện thì dừng lặp
              if (document.querySelector(".card-account, .game-products")) {
                selectedGame = true;
                console.log("Đã thấy danh sách sản phẩm game (Accounts)!");
                break;
              }

              console.log(`[Chọn Game lần ${attempt + 1}/${maxGameAttempts}]: Đang thử kích hoạt typeahead Pokémon Go...`);

              // Focus và xóa nội dung cũ (Lưu ý: skipBlur = true để không đóng popup ngbTypeahead)
              gameInput.focus();
              gameInput.click();
              setNativeValue(gameInput, "", true);
              await delay(300);

              // Nhập từ khóa tìm kiếm (ưu tiên "Pokémon Go" chuẩn xác, skipBlur = true)
              const searchTerm = attempt % 2 === 0 ? "Pokémon Go" : "Pokemon Go";
              setNativeValue(gameInput, searchTerm, true);
              try {
                gameInput.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: searchTerm }));
              } catch (e) {}
              gameInput.dispatchEvent(new Event("input", { bubbles: true }));
              gameInput.dispatchEvent(new Event("change", { bubbles: true }));
              try {
                gameInput.dispatchEvent(new KeyboardEvent("keydown", { key: "o", bubbles: true }));
                gameInput.dispatchEvent(new KeyboardEvent("keyup", { key: "o", bubbles: true }));
              } catch (e) {}

              // Chờ dropdown ngb-typeahead-window xuất hiện (poll trong tối đa 2.5s)
              let matchedOption = null;
              for (let poll = 0; poll < 12; poll++) {
                await delay(200);
                matchedOption = findPokemonGoOption();
                if (matchedOption) break;
              }

              // Nếu tìm thấy option Pokémon Go -> Click chọn bằng clickTypeaheadOption (KHÔNG blur)
              if (matchedOption) {
                console.log(`Đã tìm thấy chính xác game [${matchedOption.textContent.trim()}] -> Clicking...`);
                clickTypeaheadOption(matchedOption);
                selectedGame = true;

                // Chờ danh mục sản phẩm load ra (tối đa 15s)
                console.log("Chờ danh mục sản phẩm (Accounts) load ra từ server...");
                const prodEl = await waitForElement(".game-products, ul.row .card-account", 15000);
                if (!prodEl) {
                  // Fallback: Gõ phím Enter trên ô gameInput nếu click chưa ăn
                  console.log("Thử dispatch phím Enter trên gameInput...");
                  try {
                    gameInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, which: 13, bubbles: true }));
                  } catch (e) {}
                  await waitForElement(".game-products, ul.row .card-account", 8000);
                }
                await delay(2500); // Thêm thời gian chờ 2.5s để danh mục ổn định
                break;
              } else {
                console.log(`[Chọn Game lần ${attempt + 1}]: Server đang load getGames, chờ 1.8s rồi thử lại...`);
                await delay(1800);
              }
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
        await delay(3000);
      } else {
        const allCards = Array.from(document.querySelectorAll(".game-products li, .game-products .product-box"));
        const accountCard = allCards.find((c) => (c.textContent || "").trim().toLowerCase().includes("account"));
        if (accountCard) {
          triggerFullClick(accountCard);
          console.log("Đã click chọn Accounts (fallback text)! Chờ 3s để form render...");
          await delay(3000);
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
      await delay(2000);
    }
    return !!formReady;
  }

  // ==========================================
  // 9. LOGIC ĐIỀN FORM TỰ ĐỘNG (OFFER FORM)
  // ==========================================
  async function runAutoFillForm() {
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

    // 5. Login information
    // Đảm bảo chọn Standard ID
    const standardIdRadio = document.querySelector('nz-radio-group label[nzvalue="normal"]') || Array.from(document.querySelectorAll("nz-radio-group label")).find((l) => l.textContent.includes("Standard ID"));
    if (standardIdRadio && !standardIdRadio.classList.contains("ant-radio-wrapper-checked")) {
      const rInput = standardIdRadio.querySelector('input[type="radio"]') || standardIdRadio;
      rInput.click();
      await delay(150);
    }

    // Điền Login name & Retype login name
    const loginInput = document.querySelector('input#loginName, input[formcontrolname="loginName"]');
    if (loginInput) setNativeValue(loginInput, parsed.username);

    const retypeLoginInput = document.querySelector('input#retypeLoginName, input[formcontrolname="retypeLoginName"]');
    if (retypeLoginInput) setNativeValue(retypeLoginInput, parsed.username);

    // Mật khẩu & Retype password
    const defaultPass = config.defaultPassword || "Teamtoi273@";
    const passwordInput = document.querySelector('input#password, input[formcontrolname="password"]');
    if (passwordInput) setNativeValue(passwordInput, defaultPass);

    const retypePassInput = document.querySelector('input#retypePassword, input[formcontrolname="retypePassword"]');
    if (retypePassInput) setNativeValue(retypePassInput, defaultPass);

    // Character name: Set "Something" theo yêu cầu
    const charInput = document.querySelector('input#characterName, input[formcontrolname="characterName"]');
    if (charInput) {
      const charVal = config.characterName || "Something";
      setNativeValue(charInput, charVal);
      console.log("Đã điền Character name:", charVal);
    }

    // 6. Game Account Registration Information: Tra Tran, 0358755918, trapkm10@gmail.com, Hồ Chí Minh, Vietnam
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

    // Checkbox "Same as original"
    const isSameCheckbox = document.querySelector('p[formcontrolname="isInfoSame"] input[type="checkbox"], input[formcontrolname="isInfoSame"]');
    if (isSameCheckbox && !isSameCheckbox.checked) {
      isSameCheckbox.click();
      isSameCheckbox.dispatchEvent(new Event("change", { bubbles: true }));
      await delay(200);
    }

    // Dự phòng điền bộ phone2/email2/city2/country2 nếu có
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

    // Extra instruction: Để trống theo yêu cầu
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

    // 9. Cover Image: Tuyệt đối để trống theo yêu cầu người dùng
    console.log("Cover Image: Để trống hoàn toàn, đảm bảo không upload...");
    try {
      const coverInput = document.querySelector("app-image-upload input[type='file']");
      if (coverInput) {
        coverInput.value = "";
      }
      const coverDeleteBtns = Array.from(document.querySelectorAll(
        "app-image-upload .delete-btn, app-image-upload .anticon-delete, app-image-upload .ant-upload-list-item-card-actions, app-image-upload button.close, app-image-upload .icon-delete, app-image-upload .btn-danger, app-image-upload [nz-icon='delete']"
      ));
      coverDeleteBtns.forEach((btn) => {
        try { btn.click(); } catch(e) {}
      });
    } catch (e) {}

    // 10. Description: Xử lý hình ảnh (part_0.jpg -> part_5.jpg) & điền nội dung Description
    console.log("Đang xử lý hình ảnh (part_0.jpg -> part_5.jpg) và tạo nội dung Description...");
    const descriptionHtml = await buildDescriptionHtml(parsed.username, config);
    setTinyMCEContent(descriptionHtml);
    console.log("Đã điền xong Description kèm hình ảnh vào TinyMCE!");

    // Đảm bảo đóng hoàn toàn popup Insert Image nếu vẫn còn mở
    closeGalleryModal();
    await delay(300);

    // Đảm bảo Cover Image vẫn hoàn toàn trống sau khi xử lý gallery
    try {
      const coverInput = document.querySelector("app-image-upload input[type='file']");
      if (coverInput && coverInput.value) {
        coverInput.value = "";
      }
      const coverDeleteBtns = Array.from(document.querySelectorAll(
        "app-image-upload .delete-btn, app-image-upload .anticon-delete, app-image-upload button.close, app-image-upload .icon-delete, app-image-upload .btn-danger"
      ));
      coverDeleteBtns.forEach((btn) => {
        try { btn.click(); } catch(e) {}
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
  // 10. CHẠY VÒNG LẶP CHÍNH (MAIN AUTOMATION)
  // ==========================================
  (async () => {
    for (let i = 0; i < accountsInput.length; i++) {
      const account = accountsInput[i];
      const usernameInput = account.username;
      currentSheetId = account.sheetId || "";
      currentCustomPrice = account.customPrice || "";
      currentCustomTitle = account.customTitle || "";

      console.log(`\n========================================`);
      console.log(`Đang xử lý account ${i + 1}/${accountsInput.length}: ${usernameInput} (ID: ${currentSheetId || "N/A"}${currentCustomPrice ? ` | Price: $${currentCustomPrice}` : ""}${currentCustomTitle ? " | Custom Title" : ""})`);
      console.log(`========================================`);

      // 1. Tải extension.txt từ local server 8080
      const url = `http://localhost:8080/${encodeURIComponent(usernameInput)}/extension.txt`;
      let rawText = "";
      try {
        const res = await fetch(url);
        if (!res.ok) {
          console.error("Lỗi: Không tìm thấy extension.txt cho username: " + usernameInput);
          continue;
        }
        rawText = await res.text();
      } catch (e) {
        console.error("Lỗi kết nối tới local server (8080): " + e.message);
        alert("Lỗi kết nối tới local server (8080): " + e.message + "\nHãy đảm bảo server đang chạy tại port 8080.");
        break;
      }

      parsed = parseData(rawText);
      if (!parsed) {
        console.error("Không parse được dữ liệu cho username:", usernameInput);
        continue;
      }

      // 2. Điều hướng qua các bước: Create Offer -> Game (Pokémon Go) -> Product (Accounts)
      const isReady = await executeNavigationFlow();
      if (!isReady) {
        console.error("Không sẵn sàng form tạo offer cho:", usernameInput);
        alert(`LỖI: Không mở được form tạo offer cho tài khoản: ${usernameInput}`);
        break;
      }

      await delay(500);

      // 3. Điền toàn bộ thông tin form
      await runAutoFillForm();

      // 4. Chờ TinyMCE và form cập nhật
      console.log(`Đang chờ ${config.delayRenderMs / 1000}s để form xác nhận hợp lệ...`);
      await delay(config.delayRenderMs);

      // 5. Nhấn nút "CREATE NEW OFFER"
      let submitBtn = document.querySelector('button[type="submit"].ant-btn-primary') || document.querySelector('button[type="submit"]');
      if (!submitBtn) {
        const allBtns = Array.from(document.querySelectorAll("button"));
        submitBtn = allBtns.find((b) => b.textContent.includes("CREATE NEW OFFER"));
      }

      if (submitBtn) {
        submitBtn.click();
        console.log("Đã click nút CREATE NEW OFFER cho:", usernameInput);

        // 6. Chờ website xử lý và hiển thị thông báo thành công (app-success) hoặc quay về danh sách Offers
        let isSuccessReturn = false;
        let waitTime = config.waitSuccessTimeoutMs;
        let interval = 1000;
        let elapsed = 0;

        while (elapsed < waitTime) {
          await delay(interval);
          elapsed += interval;

          // Dấu hiệu nhận biết đã tạo offer thành công:
          // 1. Màn hình app-success với tiêu đề "CONGRATULATIONS!" hoặc "Offer #... has been created"
          const appSuccess = document.querySelector("app-success, .created-offer");
          // 2. Nút Create New Offer trên màn hình app-success
          const successCreateNewBtn = document.querySelector('app-success a[routerlink="/offers/creation"], app-success a[href="/offers/creation"]');
          // 3. Hoặc quay về trang danh sách Active Offers
          const activeOffersHeader = document.querySelector("app-active-offers");
          const isUrlOffers = window.location.pathname.includes("/offers") && !window.location.pathname.includes("/creation");

          if (appSuccess || successCreateNewBtn || activeOffersHeader || isUrlOffers) {
            isSuccessReturn = true;
            break;
          }
        }

        if (isSuccessReturn) {
          console.log(`=> Tạo thành công offer cho: ${usernameInput}!`);
          console.log("Chờ 3s để màn hình hoàn tất (app-success) ghi nhận trạng thái...");
          await delay(3000);
        } else {
          console.warn(`Quá thời gian chờ phản hồi sau khi tạo offer cho: ${usernameInput}`);
          const confirmContinue = confirm(`Quá thời gian chờ phản hồi cho account: ${usernameInput}.\nBạn có muốn tiếp tục chạy tài khoản kế tiếp không?`);
          if (!confirmContinue) break;
        }
      } else {
        console.error("Không tìm thấy nút CREATE NEW OFFER cho:", usernameInput);
        alert(`LỖI: Không tìm thấy nút submit offer cho: ${usernameInput}`);
        break;
      }

      // Nghỉ giữa các account kèm độ trễ ngẫu nhiên (Random Jitter) để mô phỏng người thật
      if (i < accountsInput.length - 1) {
        const jitterMs = Math.floor(Math.random() * 4000) + 2000; // Ngẫu nhiên cộng thêm 2 - 6 giây
        const totalDelayMs = config.delayBetweenAccountsMs + jitterMs;
        console.log(`Nghỉ ${(totalDelayMs / 1000).toFixed(1)}s (bao gồm ${(jitterMs / 1000).toFixed(1)}s ngẫu nhiên) trước khi chuyển sang account tiếp theo...`);
        await delay(totalDelayMs);
      }
    }

    console.log("HOÀN THÀNH TẤT CẢ ACCOUNTS TRÊN PLAYERAUCTIONS!");
    alert("Đã hoàn thành chạy auto tạo offer cho tất cả accounts trên PlayerAuctions!");
  })();
}
