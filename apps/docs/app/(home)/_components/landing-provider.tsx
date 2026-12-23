"use client";

import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { RequestLine } from "../_lib/request-line";
import type { Call, Profile } from "../_lib/run-action";

export type PackageManager = "npm" | "pnpm" | "yarn" | "bun";

type LandingContextValue = {
	/** The fields in every form of the page. */
	profile: Profile;
	setProfile: (changes: Partial<Profile>) => void;
	/** The last value of each field that the schema accepts. */
	validProfile: Profile;
	/** Every call that left the page, oldest first. */
	calls: Call[];
	selectedCall: Call | null;
	/** Adds a call, or replaces the one with the same id, and opens it in the inspector. */
	saveCall: (call: Call) => void;
	selectCall: (call: Call) => void;
	/** The call that the page makes by itself when it opens. */
	openingCallId: number | null;
	setOpeningCallId: (id: number) => void;
	packageManager: PackageManager;
	setPackageManager: (packageManager: PackageManager) => void;
	line: RequestLine;
};

const LandingContext = createContext<LandingContextValue | null>(null);

const OPENING_PROFILE: Profile = { name: "Ada", email: "ada@example.com" };
// Stricter than the three libraries, so that a call described as valid passes in all of them.
const EMAIL = /^[a-z0-9]+([._+-][a-z0-9]+)*@([a-z0-9]+(-[a-z0-9]+)*\.)+[a-z]{2,}$/i;

export function useLanding() {
	const context = use(LandingContext);
	if (!context) throw new Error("useLanding must be used inside of LandingProvider");
	return context;
}

export function LandingProvider({ children }: { children: ReactNode }) {
	const [line] = useState(() => new RequestLine());
	const [profile, setProfileState] = useState(OPENING_PROFILE);
	const [validProfile, setValidProfile] = useState(OPENING_PROFILE);
	const [calls, setCalls] = useState<Call[]>([]);
	const [selectedId, setSelectedId] = useState<number | null>(null);
	const [openingCallId, setOpeningCallId] = useState<number | null>(null);
	const [packageManager, setPackageManager] = useState<PackageManager>("npm");

	const setProfile = useCallback((changes: Partial<Profile>) => {
		setProfileState((current) => ({ ...current, ...changes }));
		const name = changes.name?.trim() ?? "";
		const email = changes.email ?? "";
		if (name.length >= 2 && name.length <= 20) setValidProfile((current) => ({ ...current, name }));
		if (EMAIL.test(email)) setValidProfile((current) => ({ ...current, email }));
	}, []);
	const selectCall = useCallback((call: Call) => setSelectedId(call.id), []);
	const saveCall = useCallback((call: Call) => {
		setCalls((current) =>
			current.some(({ id }) => id === call.id)
				? current.map((other) => (other.id === call.id ? call : other))
				: [...current, call]
		);
		setSelectedId(call.id);
	}, []);

	const value = useMemo(
		() => ({
			profile,
			setProfile,
			validProfile,
			calls,
			selectedCall: calls.find(({ id }) => id === selectedId) ?? null,
			saveCall,
			selectCall,
			openingCallId,
			setOpeningCallId,
			packageManager,
			setPackageManager,
			line,
		}),
		[profile, setProfile, validProfile, calls, selectedId, saveCall, selectCall, openingCallId, packageManager, line]
	);

	return <LandingContext value={value}>{children}</LandingContext>;
}
