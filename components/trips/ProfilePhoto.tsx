import { useRef } from "react";
import { Avatar } from "../ui/marks/Avatar";
import { FileInput } from "../ui/fields/FileInput";

export function ProfilePhoto({
  name,
  email,
  photo,
  busy,
  choose,
  remove,
}: {
  name: string;
  email: string;
  photo?: string;
  busy: boolean;
  choose: (file: File) => void;
  remove: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const choosePhoto = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Avatar large name={name} photo={photo} />
      <div>
        <strong>{email}</strong>
        <div>
          <button
            ref={choosePhoto}
            type="button"
            className="activity-link"
            disabled={busy}
            onClick={() => file.current?.showPicker()}
          >
            {photo ? "Change photo" : "Add photo"}
          </button>
          {photo && (
            <button
              type="button"
              className="activity-link"
              aria-label="Remove photo"
              disabled={busy}
              onClick={() => {
                remove();
                choosePhoto.current?.focus();
              }}
            >
              Remove
            </button>
          )}
        </div>
        <FileInput ref={file} label="Photo" accept="image/*" choose={choose} />
      </div>
    </>
  );
}
