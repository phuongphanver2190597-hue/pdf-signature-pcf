/// <reference types="powerapps-component-framework" />

import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { PdfViewer, SignaturePosition } from "./PdfViewer";

export class PdfSignatureLocator
  implements ComponentFramework.StandardControl<IInputs, IOutputs>
{
  private container: HTMLDivElement;
  private viewer: PdfViewer | undefined;
  private notifyOutputChanged: () => void;
  private currentPosition: SignaturePosition | null = null;

  public init(
    context: ComponentFramework.Context<IInputs>,
    notifyOutputChanged: () => void,
    state: ComponentFramework.Dictionary,
    container: HTMLDivElement
  ): void {
    this.container = container;
    this.notifyOutputChanged = notifyOutputChanged;

    this.viewer = new PdfViewer(this.container, (position) => {
      this.currentPosition = position;
      this.notifyOutputChanged();
    });

    void context;
    void state;
  }

  public updateView(): void {
    return;
  }

  public getOutputs(): IOutputs {
    return {
      Page: this.currentPosition?.page ?? 0,
      X: this.currentPosition?.x ?? 0,
      Y: this.currentPosition?.y ?? 0,
      Width: this.currentPosition?.width ?? 0,
      Height: this.currentPosition?.height ?? 0,
      PlacementJson: this.currentPosition
        ? JSON.stringify(this.currentPosition)
        : ""
    };
  }

  public destroy(): void {
    this.container.replaceChildren();
    this.viewer = undefined;
  }
}