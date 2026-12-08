// =========================================================================
// PlayerAuctions Extension V1 - Main World Bridge Script
// Chạy trong ngữ cảnh MAIN WORLD của trang playerauctions.com
// Giúp can thiệp trực tiếp vào Angular và TinyMCE mà không bị hạn chế Isolated World / CSP
// =========================================================================

(function initPlayerAuctionsBridge() {
  if (window.__PA_MAIN_BRIDGE_READY__) return;
  window.__PA_MAIN_BRIDGE_READY__ = true;

  console.log("%c[PlayerAuctions Extension] Main World Bridge đã kích hoạt!", "color: #0070ba; font-weight: bold;");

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

  window.addEventListener("message", async (event) => {
    // Chỉ nhận message từ extension
    if (!event.data || event.data.source !== "PA_EXTENSION") return;

    const action = event.data.action;

    // -------------------------------------------------------------
    // ACTION 1.1: UPLOAD ĐƠN LẺ TỪNG ẢNH VÀO GALLERY
    // -------------------------------------------------------------
    if (action === "UPLOAD_SINGLE_IMAGE") {
      const img = event.data.image;
      if (!img) return;

      console.log(`[PA Main World] Bắt đầu gán file đơn lẻ vào gallery input: ${img.name}...`);

      try {
        const fileInput = getGalleryFileInput();

        if (!fileInput) {
          console.warn("[PA Main World] Không tìm thấy input[type='file'] trong gallery modal (đã loại trừ Cover Image)!");
          window.postMessage({ source: "PA_MAIN_WORLD", action: "UPLOAD_ERROR", error: "fileInput not found", name: img.name }, "*");
          return;
        }

        const res = await fetch(img.dataUrl);
        const blob = await res.blob();
        const file = new File([blob], img.name || "part.jpg", { type: blob.type || "image/jpeg" });

        const dt = new DataTransfer();
        dt.items.add(file);

        // Reset value trước khi gán để Angular luôn phát hiện change
        fileInput.value = "";
        fileInput.files = dt.files;
        console.log(`[PA Main World] Đã gán ${img.name} (${blob.size} bytes) vào gallery input.files`);

        // Kích hoạt chuỗi sự kiện native
        fileInput.dispatchEvent(new Event("input", { bubbles: true }));
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));

        if (window.jQuery) {
          try {
            window.jQuery(fileInput).trigger("input").trigger("change");
          } catch (e) {}
        }

        console.log(`[PA Main World] Đã kích hoạt change/input cho ${img.name}. Chờ Angular upload lên Azure CDN...`);
        window.postMessage({ source: "PA_MAIN_WORLD", action: "SINGLE_UPLOAD_TRIGGERED", name: img.name }, "*");
      } catch (err) {
        console.error(`[PA Main World] Lỗi khi upload đơn lẻ ${img.name}:`, err);
        window.postMessage({ source: "PA_MAIN_WORLD", action: "UPLOAD_ERROR", error: err.message, name: img.name }, "*");
      }
    }

    // -------------------------------------------------------------
    // ACTION 1.2: UPLOAD NHIỀU ẢNH (FALLBACK)
    // -------------------------------------------------------------
    if (action === "UPLOAD_IMAGES") {
      const images = event.data.images || [];
      console.log(`[PA Main World] Nhận yêu cầu upload batch ${images.length} ảnh vào Gallery...`);

      try {
        const fileInput = getGalleryFileInput();

        if (!fileInput) {
          console.warn("[PA Main World] Không tìm thấy input[type='file'] trong gallery modal!");
          window.postMessage({ source: "PA_MAIN_WORLD", action: "UPLOAD_ERROR", error: "fileInput not found" }, "*");
          return;
        }

        const dt = new DataTransfer();

        for (const img of images) {
          try {
            const res = await fetch(img.dataUrl);
            const blob = await res.blob();
            const file = new File([blob], img.name || "image.jpg", { type: blob.type || "image/jpeg" });
            dt.items.add(file);
          } catch (e) {
            console.error(`[PA Main World] Lỗi convert file ${img.name}:`, e);
          }
        }

        if (dt.items.length === 0) {
          window.postMessage({ source: "PA_MAIN_WORLD", action: "UPLOAD_ERROR", error: "empty files" }, "*");
          return;
        }

        fileInput.value = "";
        fileInput.files = dt.files;
        fileInput.dispatchEvent(new Event("input", { bubbles: true }));
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));

        if (window.jQuery) {
          try {
            window.jQuery(fileInput).trigger("input").trigger("change");
          } catch (jqErr) {}
        }

        window.postMessage({ source: "PA_MAIN_WORLD", action: "UPLOAD_TRIGGERED", count: dt.files.length }, "*");
      } catch (err) {
        console.error("[PA Main World] Lỗi khi xử lý upload batch:", err);
        window.postMessage({ source: "PA_MAIN_WORLD", action: "UPLOAD_ERROR", error: err.message }, "*");
      }
    }

    // -------------------------------------------------------------
    // ACTION 2: CẬP NHẬT NỘI DUNG TINYMCE DESCRIPTION
    // -------------------------------------------------------------
    if (action === "SET_TINYMCE") {
      const htmlContent = event.data.html || "";
      try {
        const editor = window.tinymce && (window.tinymce.get("editor") || window.tinymce.activeEditor);
        if (editor) {
          editor.setContent(htmlContent);
          editor.fire("change");
          editor.fire("input");
          editor.save();
          console.log("[PA Main World] Đã cập nhật TinyMCE thành công qua activeEditor API!");
          window.postMessage({ source: "PA_MAIN_WORLD", action: "SET_TINYMCE_OK" }, "*");
        } else {
          console.warn("[PA Main World] window.tinymce.activeEditor không sẵn sàng!");
        }
      } catch (err) {
        console.warn("[PA Main World] Lỗi khi gọi editor.setContent:", err);
      }
    }

    // -------------------------------------------------------------
    // ACTION 3: CLICK VÀO ẢNH TRONG GALLERY ĐỂ CHÈN
    // -------------------------------------------------------------
    if (action === "CLICK_IMAGE") {
      const src = event.data.src;
      try {
        const imgs = Array.from(document.querySelectorAll("#cardDetails img.card-img-top, .gallery-container img.card-img-top"));
        const targetImg = imgs.find((i) => i.src === src);
        if (targetImg) {
          triggerFullClick(targetImg);
          console.log(`[PA Main World] Đã click vào ảnh: ${src}`);
        }
      } catch (err) {
        console.warn("[PA Main World] Lỗi click ảnh:", err);
      }
    }

    // -------------------------------------------------------------
    // ACTION 4: ĐÓNG POPUP INSERT IMAGE (NG-ZORRO ANT-MODAL TRIỆT ĐỂ)
    // -------------------------------------------------------------
    if (action === "CLOSE_GALLERY_MODAL") {
      console.log("[PA Main World] Đang đóng popup Insert Image (Ng-Zorro Modal)...");

      // 1. Tìm chính xác nút Close từ cấu trúc HTML Ng-Zorro:
      // <button aria-label="Close" nz-modal-close="" class="ant-modal-close ...">
      //   <span class="ant-modal-close-x">
      //     <span nz-icon="" class="anticon ant-modal-close-icon anticon-close ...">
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

      // Tìm từ #cardDetails lên .ant-modal-content
      const cardDetails = document.querySelector("#cardDetails");
      const modalContent = cardDetails ? cardDetails.closest(".ant-modal-content") : null;

      if (modalContent) {
        for (const sel of closeSelectors) {
          const target = modalContent.querySelector(sel);
          if (target) {
            triggerFullClick(target);
            console.log(`[PA Main World] Đã click nút close trong modalContent: [${sel}]`);
          }
        }
      }

      // Quét tất cả các nút close trên toàn document
      for (const sel of closeSelectors) {
        const targets = Array.from(document.querySelectorAll(sel));
        for (const target of targets) {
          triggerFullClick(target);
        }
      }

      // 2. Dispatch phím Escape trên document và window (Ng-Zorro nzKeyboard)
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

      // 3. Click vào lớp phủ .ant-modal-wrap để đóng (nzMaskClosable)
      const wraps = Array.from(document.querySelectorAll(".ant-modal-wrap, .ant-modal-mask, .cdk-overlay-backdrop"));
      for (const wrap of wraps) {
        triggerFullClick(wrap);
      }

      // 4. Cưỡng chế ẩn / dọn dẹp CDK Overlay nếu modal không chịu đóng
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
          console.log("[PA Main World] Đã hoàn tất dọn dẹp đóng popup Insert Image.");
        } catch (e) {}
      }, 150);
    }

    // -------------------------------------------------------------
    // ACTION 5: CHỌN GAME POKÉMON GO TRONG MAIN CONTEXT
    // -------------------------------------------------------------
    if (action === "SELECT_GAME") {
      try {
        const allBtns = Array.from(document.querySelectorAll(
          "ngb-typeahead-window button, button[id*='ngb-typeahead'], .dropdown-item"
        ));
        const pkmBtn = allBtns.find((b) => {
          const txt = (b.textContent || "").toLowerCase().replace(/é/g, "e").trim();
          return txt === "pokemon go";
        });
        if (pkmBtn) {
          console.log("[PA Main World] Đang click chọn Pokémon Go từ Main World...");
          try { pkmBtn.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
          const opts = { bubbles: true, cancelable: true, view: window };
          try { pkmBtn.dispatchEvent(new MouseEvent("mouseenter", opts)); } catch (e) {}
          try { pkmBtn.dispatchEvent(new MouseEvent("mousedown", opts)); } catch (e) {}
          try { pkmBtn.dispatchEvent(new MouseEvent("mouseup", opts)); } catch (e) {}
          pkmBtn.click();
        }
      } catch (err) {
        console.warn("[PA Main World] Lỗi SELECT_GAME:", err);
      }
    }

    // -------------------------------------------------------------
    // ACTION 5.5: MỞ DROPDOWN TYPEAHEAD-FOCUS TRONG MAIN CONTEXT (KHÔNG GÕ CHỮ)
    // -------------------------------------------------------------
    if (action === "OPEN_GAME_DROPDOWN") {
      try {
        const inp = document.querySelector(
          'app-index input#typeahead-focus, input#typeahead-focus, input[placeholder="Select a game..."], .game-search input'
        );
        if (inp) {
          const opts = { bubbles: true, cancelable: true, view: window };
          inp.focus();
          inp.dispatchEvent(new FocusEvent("focus", { bubbles: true }));
          inp.dispatchEvent(new MouseEvent("mousedown", opts));
          inp.dispatchEvent(new MouseEvent("mouseup", opts));
          inp.dispatchEvent(new MouseEvent("click", opts));
          console.log("[PA Main World] Đã kích hoạt mở dropdown typeahead-focus (focus + click)!");
        }
      } catch (err) {
        console.warn("[PA Main World] Lỗi OPEN_GAME_DROPDOWN:", err);
      }
    }

    // -------------------------------------------------------------
    // ACTION 6: KÍCH HOẠT TYPEAHEAD TÌM GAME TRONG MAIN CONTEXT (ANGULAR ZONE)
    // -------------------------------------------------------------
    if (action === "TRIGGER_GAME_SEARCH") {
      try {
        const searchTerm = event.data.searchTerm || "Pokémon Go";
        const inp = document.querySelector(
          'app-index input#typeahead-focus, input#typeahead-focus, input[placeholder="Select a game..."], .game-search input'
        );
        if (inp) {
          const opts = { bubbles: true, cancelable: true, view: window };
          inp.focus();
          inp.dispatchEvent(new FocusEvent("focus", { bubbles: true }));
          inp.dispatchEvent(new MouseEvent("mousedown", opts));
          inp.dispatchEvent(new MouseEvent("mouseup", opts));
          inp.dispatchEvent(new MouseEvent("click", opts));

          const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
          if (nativeSetter) {
            nativeSetter.call(inp, searchTerm);
          } else {
            inp.value = searchTerm;
          }

          try {
            inp.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: searchTerm }));
          } catch (e) {}
          inp.dispatchEvent(new Event("input", { bubbles: true }));
          console.log(`[PA Main World] Đã kích hoạt typeahead-focus với từ khóa: "${searchTerm}"`);
        }
      } catch (err) {
        console.warn("[PA Main World] Lỗi TRIGGER_GAME_SEARCH:", err);
      }
    }
  });
})();
