import type { Ref } from "react";
import { ExternalLink } from "lucide-react";
import { FileInput } from "../../ui/fields/FileInput";

export function ChooseFile({
  input,
  choose,
}: {
  input: Ref<HTMLInputElement>;
  choose: (file: File) => void;
}) {
  return (
    <>
      <p className="add-saved">Import Google Maps list</p>
      <div className="form add-fields numbered-steps">
        <div>
          <span id="map-list-export">1. Export only “Saved”</span>
          <a
            className="outline-new"
            data-first
            aria-describedby="map-list-export"
            href="https://takeout.google.com"
            target="_blank"
            rel="noreferrer"
          >
            Google Takeout
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        </div>
        <div>2. Choose the zip file that Google sends you</div>
        <FileInput ref={input} label="Google Takeout file" accept=".zip,.csv" choose={choose} />
      </div>
    </>
  );
}
