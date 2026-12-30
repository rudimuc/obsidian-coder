import { Coder } from "./Coder";

const INPUT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const OUTPUT_CHARS = "NOPQRSTUVWXYZABCDEFGHIJKLMnopqrstuvwxyzabcdefghijklm5678901234";

/** Applies the self-inverse ROT18 cipher (ROT13 for letters, ROT5 for digits). */
function rot18(text: string): string {
	return text.replace(/[A-Za-z0-9]/g, (c) => OUTPUT_CHARS[INPUT_CHARS.indexOf(c)]);
}

/** Encodes plain text using ROT18. */
export class Rot18Encoder implements Coder {
	from = "text";
	to = "rot18";

	transform(text: string): string {
		return rot18(text);
	}

	checkInput(text: string): boolean {
		return typeof text === "string";
	}
}

/** Decodes ROT18-encoded text back to plain text. */
export class Rot18Decoder implements Coder {
	from = "rot18";
	to = "text";

	transform(text: string): string {
		return rot18(text);
	}

	checkInput(text: string): boolean {
		return typeof text === "string";
	}
}
