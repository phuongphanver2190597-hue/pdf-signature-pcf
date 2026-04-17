import * as pdfjsLib from "pdfjs-dist";

(pdfjsLib as typeof pdfjsLib).GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

export interface SignaturePosition {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export class PdfViewer {
  private container: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private input: HTMLInputElement;
  private title: HTMLDivElement;
  private button: HTMLButtonElement;
  private status: HTMLDivElement;
  private navBar: HTMLDivElement;
  private prevButton: HTMLButtonElement;
  private nextButton: HTMLButtonElement;
  private pageLabel: HTMLDivElement;

  private viewerHost: HTMLDivElement;
  private pageLayer: HTMLDivElement;
  private signatureBox: HTMLDivElement | null = null;
  private addSignatureButton: HTMLButtonElement;
  private positionLabel: HTMLDivElement;

  private pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;
  private currentPage = 1;
  private totalPages = 0;
  private scale = 1.2;

  private signature: SignaturePosition | null = null;
  private dragging = false;
  private dragOffsetX = 0;
  private dragOffsetY = 0;

constructor(
  container: HTMLDivElement,
  onPositionChanged?: (position: SignaturePosition | null) => void
) {
    this.container = container;
    this.container.innerHTML = "";
    this.container.style.display = "flex";
    this.container.style.flexDirection = "column";
    this.container.style.gap = "8px";
    this.container.style.padding = "8px";
    this.container.style.boxSizing = "border-box";
    this.container.style.width = "100%";
    this.container.style.height = "100%";
    this.container.style.background = "#ffffff";
    this.container.style.border = "1px solid #d0d0d0";

    this.title = document.createElement("div");
    this.title.textContent = "Chọn file PDF để xem";
    this.title.style.fontSize = "14px";
    this.title.style.fontWeight = "600";

    this.button = document.createElement("button");
    this.button.textContent = "Chọn PDF";
    this.button.style.width = "140px";
    this.button.style.height = "36px";
    this.button.style.cursor = "pointer";

    this.addSignatureButton = document.createElement("button");
    this.addSignatureButton.textContent = "Thêm chữ ký";
    this.addSignatureButton.style.width = "140px";
    this.addSignatureButton.style.height = "36px";
    this.addSignatureButton.style.cursor = "pointer";
    this.addSignatureButton.disabled = true;

    this.input = document.createElement("input");
    this.input.type = "file";
    this.input.accept = "application/pdf";
    this.input.style.display = "none";

    this.status = document.createElement("div");
    this.status.textContent = "";
    this.status.style.fontSize = "12px";
    this.status.style.color = "#444";

    this.positionLabel = document.createElement("div");
    this.positionLabel.textContent = "Chưa có chữ ký";
    this.positionLabel.style.fontSize = "12px";
    this.positionLabel.style.color = "#444";

    this.navBar = document.createElement("div");
    this.navBar.style.display = "flex";
    this.navBar.style.alignItems = "center";
    this.navBar.style.gap = "8px";
    this.navBar.style.flexWrap = "wrap";

    this.prevButton = document.createElement("button");
    this.prevButton.textContent = "Trang trước";
    this.prevButton.disabled = true;

    this.nextButton = document.createElement("button");
    this.nextButton.textContent = "Trang sau";
    this.nextButton.disabled = true;

    this.pageLabel = document.createElement("div");
    this.pageLabel.textContent = "Trang 0 / 0";
    this.pageLabel.style.fontSize = "13px";

    this.navBar.appendChild(this.button);
    this.navBar.appendChild(this.addSignatureButton);
    this.navBar.appendChild(this.prevButton);
    this.navBar.appendChild(this.nextButton);
    this.navBar.appendChild(this.pageLabel);

    this.viewerHost = document.createElement("div");
    this.viewerHost.style.width = "100%";
    this.viewerHost.style.flex = "1";
    this.viewerHost.style.overflow = "auto";
    this.viewerHost.style.border = "1px solid #cccccc";
    this.viewerHost.style.background = "#f7f7f7";
    this.viewerHost.style.padding = "12px";
    this.viewerHost.style.boxSizing = "border-box";

    this.pageLayer = document.createElement("div");
    this.pageLayer.style.position = "relative";
    this.pageLayer.style.display = "inline-block";
    this.pageLayer.style.background = "#ffffff";

    this.canvas = document.createElement("canvas");
    this.canvas.style.display = "block";
    this.canvas.style.background = "#ffffff";

    this.pageLayer.appendChild(this.canvas);
    this.viewerHost.appendChild(this.pageLayer);

    this.button.onclick = () => {
      this.input.click();
    };

    this.input.onchange = (e: Event) => {
      const target = e.target as HTMLInputElement;
      const file = target.files?.[0];
      if (file) {
        this.title.textContent = `Đang mở: ${file.name}`;
        this.status.textContent = "Đang tải PDF...";
        void this.loadPdf(file);
      }
    };

    this.addSignatureButton.onclick = () => {
      this.createOrShowSignature();
    };

    this.prevButton.onclick = () => {
      if (this.currentPage > 1) {
        this.currentPage -= 1;
        void this.renderPage(this.currentPage);
      }
    };

    this.nextButton.onclick = () => {
      if (this.currentPage < this.totalPages) {
        this.currentPage += 1;
        void this.renderPage(this.currentPage);
      }
    };

    this.container.appendChild(this.title);
    this.container.appendChild(this.input);
    this.container.appendChild(this.navBar);
    this.container.appendChild(this.status);
    this.container.appendChild(this.positionLabel);
    this.container.appendChild(this.viewerHost);

    document.addEventListener("mousemove", this.onMouseMove);
    document.addEventListener("mouseup", this.onMouseUp);
  }

  public async loadPdf(file: File): Promise<void> {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const typedArray = new Uint8Array(arrayBuffer);

      const loadingTask = pdfjsLib.getDocument({ data: typedArray });
      this.pdfDoc = await loadingTask.promise;

      this.totalPages = this.pdfDoc.numPages;
      this.currentPage = 1;
      this.addSignatureButton.disabled = false;
      this.signature = null;
      this.removeSignatureBox();

      this.updateNavigation();
      await this.renderPage(this.currentPage);
    } catch (error) {
      console.error("Lỗi load PDF:", error);
      this.status.textContent = `Lỗi load PDF: ${String(error)}`;
    }
  }

  private async renderPage(pageNumber: number): Promise<void> {
    if (!this.pdfDoc) {
      return;
    }

    try {
      this.status.textContent = `Đang render trang ${pageNumber}...`;

      const page = await this.pdfDoc.getPage(pageNumber);
      const viewport = page.getViewport({ scale: this.scale });

      const context = this.canvas.getContext("2d");
      if (!context) {
        this.status.textContent = "Không lấy được canvas context.";
        return;
      }

      this.canvas.width = Math.floor(viewport.width);
      this.canvas.height = Math.floor(viewport.height);
      this.canvas.style.width = `${Math.floor(viewport.width)}px`;
      this.canvas.style.height = `${Math.floor(viewport.height)}px`;

      this.pageLayer.style.width = `${Math.floor(viewport.width)}px`;
      this.pageLayer.style.height = `${Math.floor(viewport.height)}px`;

      context.clearRect(0, 0, this.canvas.width, this.canvas.height);

      await page.render({
        canvasContext: context,
        viewport
      }).promise;

      this.status.textContent = "Render PDF thành công.";
      this.updateNavigation();
      this.restoreSignatureForCurrentPage();
    } catch (error) {
      console.error("Lỗi render PDF:", error);
      this.status.textContent = `Lỗi render PDF: ${String(error)}`;
    }
  }

  private updateNavigation(): void {
    this.pageLabel.textContent = `Trang ${this.currentPage} / ${this.totalPages}`;
    this.prevButton.disabled = this.currentPage <= 1;
    this.nextButton.disabled = this.currentPage >= this.totalPages;
  }

  private createOrShowSignature(): void {
    const defaultWidth = 160;
    const defaultHeight = 60;

    this.signature = {
      page: this.currentPage,
      x: 40,
      y: 40,
      width: defaultWidth,
      height: defaultHeight
    };

    if (!this.signatureBox) {
      this.signatureBox = document.createElement("div");
      this.signatureBox.textContent = "Ký tại đây";
      this.signatureBox.style.position = "absolute";
      this.signatureBox.style.left = "0px";
      this.signatureBox.style.top = "0px";
      this.signatureBox.style.width = `${defaultWidth}px`;
      this.signatureBox.style.height = `${defaultHeight}px`;
      this.signatureBox.style.border = "2px dashed #d83b01";
      this.signatureBox.style.background = "rgba(216,59,1,0.10)";
      this.signatureBox.style.color = "#d83b01";
      this.signatureBox.style.fontWeight = "600";
      this.signatureBox.style.display = "flex";
      this.signatureBox.style.alignItems = "center";
      this.signatureBox.style.justifyContent = "center";
      this.signatureBox.style.cursor = "move";
      this.signatureBox.style.userSelect = "none";
      this.signatureBox.style.boxSizing = "border-box";
      this.signatureBox.style.zIndex = "10";

      this.signatureBox.addEventListener("mousedown", this.onMouseDown);
      this.pageLayer.appendChild(this.signatureBox);
    }

    this.restoreSignatureForCurrentPage();
    this.updatePositionLabel();
  }

  private restoreSignatureForCurrentPage(): void {
    if (!this.signatureBox) {
      return;
    }

    if (!this.signature || this.signature.page !== this.currentPage) {
      this.signatureBox.style.display = "none";
      return;
    }

    this.signatureBox.style.display = "flex";
    this.signatureBox.style.left = `${this.signature.x}px`;
    this.signatureBox.style.top = `${this.signature.y}px`;
    this.signatureBox.style.width = `${this.signature.width}px`;
    this.signatureBox.style.height = `${this.signature.height}px`;
    this.updatePositionLabel();
  }

  private removeSignatureBox(): void {
    if (this.signatureBox) {
      this.signatureBox.removeEventListener("mousedown", this.onMouseDown);
      this.signatureBox.remove();
      this.signatureBox = null;
    }
    this.positionLabel.textContent = "Chưa có chữ ký";
  }

  private onMouseDown = (event: MouseEvent): void => {
    if (!this.signatureBox || !this.signature) {
      return;
    }

    const boxRect = this.signatureBox.getBoundingClientRect();
    this.dragging = true;
    this.dragOffsetX = event.clientX - boxRect.left;
    this.dragOffsetY = event.clientY - boxRect.top;
  };

  private onMouseMove = (event: MouseEvent): void => {
    if (!this.dragging || !this.signatureBox || !this.signature) {
      return;
    }

    const layerRect = this.pageLayer.getBoundingClientRect();

    let newX = event.clientX - layerRect.left - this.dragOffsetX;
    let newY = event.clientY - layerRect.top - this.dragOffsetY;

    const maxX = this.pageLayer.clientWidth - this.signature.width;
    const maxY = this.pageLayer.clientHeight - this.signature.height;

    if (newX < 0) newX = 0;
    if (newY < 0) newY = 0;
    if (newX > maxX) newX = maxX;
    if (newY > maxY) newY = maxY;

    this.signature.x = Math.round(newX);
    this.signature.y = Math.round(newY);

    this.signatureBox.style.left = `${this.signature.x}px`;
    this.signatureBox.style.top = `${this.signature.y}px`;

    this.updatePositionLabel();
  };

  private onMouseUp = (): void => {
    this.dragging = false;
  };

  private updatePositionLabel(): void {
    if (!this.signature) {
      this.positionLabel.textContent = "Chưa có chữ ký";
      return;
    }

    this.positionLabel.textContent =
      `Chữ ký: page=${this.signature.page}, x=${this.signature.x}, y=${this.signature.y}, width=${this.signature.width}, height=${this.signature.height}`;
  }
}