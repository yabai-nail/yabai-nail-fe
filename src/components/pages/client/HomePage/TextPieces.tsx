import { Fragment } from "react";

import { DataText } from "@/components/site";

import type { TextPiece } from "./home-model";

/** Our copy as plain text, API strings through DataText (lang="ja" when Japanese). */
export const TextPieces = ({ pieces }: { pieces: ReadonlyArray<TextPiece> }) => (
  <>
    {pieces.map((piece, index) =>
      piece.data ? (
        <DataText key={index} text={piece.text} />
      ) : (
        <Fragment key={index}>{piece.text}</Fragment>
      ),
    )}
  </>
);
