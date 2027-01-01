import { useRef } from "react";
import { Avatar } from "../ui/marks/Avatar";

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
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          aria-label="Photo"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            // Outside: A browser says nothing when the same file is chosen again, unless the field was emptied.
            e.target.value = "";
            if (chosen) choose(chosen);
          }}
        />
      </div>
    </>
  );
}
