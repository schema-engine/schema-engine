import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { DerivedResult, FormRuntime } from '@schema-engine/forms';
import { useFormContext, useWatch } from '../../hooks/form-state/index.js';
import { useFormRuntime } from '../../hooks/use-form-context.js';
import { useOptionalViewContext } from '../../contexts/view-context.js';
import './form-debugger.css';

export interface FormDebuggerProps {
	/** Open the panel on mount instead of showing the collapsed trigger. */
	defaultOpen?: boolean;
	/** Show each step's description in the step timeline. */
	showStepDetails?: boolean;
	/** Show the form state, values, and errors section. */
	showFormState?: boolean;
	/** Show the derived results section, for a form that lists `derivations`. */
	showDerived?: boolean;
}

function CloseIcon() {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width="18"
			height="18"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			aria-hidden="true"
		>
			<path d="M18 6 6 18" />
			<path d="m6 6 12 12" />
		</svg>
	);
}

function DebuggerHeader({
	title,
	currentStep,
	totalSteps,
	onClose,
}: {
	title: string;
	currentStep: number;
	totalSteps: number;
	onClose: () => void;
}) {
	return (
		<div className="form-debugger__header">
			<div>
				<h3 className="form-debugger__header-title">{title}</h3>
				{totalSteps > 1 && (
					<span className="form-debugger__header-subtitle">
						Step {currentStep + 1} / {totalSteps}
					</span>
				)}
			</div>
			<button type="button" onClick={onClose} className="form-debugger__close-button" aria-label="Close debugger">
				<CloseIcon />
			</button>
		</div>
	);
}

function DebuggerProgress({ currentStep, totalSteps }: { currentStep: number; totalSteps: number }) {
	return (
		<div>
			<div className="form-debugger__section-title">Progress</div>
			<div className="form-debugger__progress">
				<div
					className="form-debugger__progress-fill"
					style={{ width: `${((currentStep + 1) / totalSteps) * 100}%` }}
				/>
			</div>
		</div>
	);
}

function DebuggerSteps({
	steps,
	currentStep,
	showDetails,
}: {
	steps: Array<{
		id: string;
		title?: string;
		description?: string;
		isInvalid?: boolean;
		isVisited?: boolean;
	}>;
	currentStep: number;
	showDetails: boolean;
}) {
	return (
		<div>
			<div className="form-debugger__section-title">Steps</div>
			<div className="form-debugger__timeline">
				{steps.map((step, index) => (
					<div
						key={step.id}
						className={`form-debugger__timeline-item ${index === currentStep ? 'form-debugger__timeline-item--active' : ''}`}
					>
						<div>
							<div className="form-debugger__step-title">{step.title ?? `Step ${index + 1}`}</div>
							{step.description && showDetails && (
								<div className="form-debugger__step-description">{step.description}</div>
							)}
							<div className="form-debugger__timeline-meta">
								{!step.isInvalid && step.isVisited && (
									<span className="form-debugger__badge form-debugger__badge--valid">Valid</span>
								)}
								{step.isInvalid && (
									<span className="form-debugger__badge form-debugger__badge--invalid">Invalid</span>
								)}
								{step.isVisited && (
									<span className="form-debugger__badge form-debugger__badge--visited">Visited</span>
								)}
							</div>
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

function DebuggerFormState({
	formState,
	formValues,
	submissionStatus,
	invalidSteps,
}: {
	formState: { isValid: boolean; errors: Record<string, unknown> };
	formValues: unknown;
	submissionStatus: string;
	invalidSteps?: string[];
}) {
	return (
		<div>
			<div className="form-debugger__section-title">Form state</div>
			<div className="form-debugger__details">
				<div className="form-debugger__detail-row">
					<span className="form-debugger__detail-label">Valid</span>
					<code className="form-debugger__detail-value">{String(formState.isValid)}</code>
				</div>
				<div className="form-debugger__detail-row">
					<span className="form-debugger__detail-label">Submission</span>
					<code className="form-debugger__detail-value">{submissionStatus}</code>
				</div>
				{invalidSteps ? (
					<div className="form-debugger__detail-row">
						<span className="form-debugger__detail-label">Invalid steps</span>
						<code className="form-debugger__detail-value">{JSON.stringify(invalidSteps)}</code>
					</div>
				) : null}
			</div>
			<pre className="form-debugger__pre">{JSON.stringify(formValues, null, 2)}</pre>
			{Object.keys(formState.errors).length > 0 && (
				<pre className="form-debugger__pre">{JSON.stringify(formState.errors, null, 2)}</pre>
			)}
		</div>
	);
}

/** What the debugger says of a derived result: its status and reason, and each issue's type and path, never a value. */
function describeDerived(result: DerivedResult | undefined): { status: string; issues: string[] } {
	if (!result) return { status: 'unknown', issues: [] };
	const status = result.status === 'idle' ? `idle (${result.reason})` : result.status;
	const issues = 'issues' in result ? result.issues : [];
	return {
		status,
		issues: issues.map(({ type, params }) => {
			const path = params?.path;
			return typeof path === 'string' && path !== '' ? `${type} at ${path}` : type;
		}),
	};
}

/**
 * One derivation's row, read through `useSyncExternalStore` so it follows an asynchronous result settling.
 *
 * @remarks `getDerived` answers the same object until the result changes, which is what a store snapshot must do, and the
 * runtime's `subscribe` is notified when an answer settles, which changes no snapshot of the runtime.
 */
function DebuggerDerivedRow({ id, runtime }: { id: string; runtime: FormRuntime }) {
	const result = useSyncExternalStore(
		runtime.subscribe,
		() => runtime.getDerived?.(id),
		() => runtime.getDerived?.(id),
	);
	const { status, issues } = describeDerived(result);
	return (
		<div className="form-debugger__detail-row">
			<span className="form-debugger__detail-label">{id}</span>
			<code className="form-debugger__detail-value">{[status, ...issues].join(', ')}</code>
		</div>
	);
}

function DebuggerDerived({ ids, runtime }: { ids: string[]; runtime: FormRuntime }) {
	return (
		<div>
			<div className="form-debugger__section-title">Derived</div>
			<div className="form-debugger__details" data-testid="form-debugger-derived">
				{ids.map((id) => (
					<DebuggerDerivedRow key={id} id={id} runtime={runtime} />
				))}
			</div>
		</div>
	);
}

function DebuggerNav({
	steps,
	currentStep,
	navigation,
}: {
	steps: Array<{ id: string; title?: string; isVisited?: boolean }>;
	currentStep: number;
	navigation: {
		goToPreviousStep: () => void;
		goToNextStep: () => void;
		goToStep: (stepId: string) => void;
		canGoToStep: (stepId: string) => boolean;
		isFirstStep: boolean;
		canGoNext: boolean;
	};
}) {
	return (
		<div className="form-debugger__nav">
			<button
				type="button"
				onClick={navigation.goToPreviousStep}
				disabled={navigation.isFirstStep}
				className="form-debugger__nav-button"
			>
				Previous
			</button>
			<div className="form-debugger__nav-dots">
				{steps.map((step, index) => (
					<button
						key={step.id}
						type="button"
						onClick={() => navigation.goToStep(step.id)}
						disabled={index !== currentStep && !navigation.canGoToStep(step.id)}
						className={[
							'form-debugger__nav-dot',
							index === currentStep && 'form-debugger__nav-dot--active',
							index < currentStep && 'form-debugger__nav-dot--completed',
							index !== currentStep &&
								!navigation.canGoToStep(step.id) &&
								'form-debugger__nav-dot--disabled',
						]
							.filter(Boolean)
							.join(' ')}
						aria-label={`Go to ${step.title ?? `step ${index + 1}`}`}
					/>
				))}
			</div>
			<button
				type="button"
				onClick={navigation.goToNextStep}
				disabled={!navigation.canGoNext}
				className="form-debugger__nav-button"
			>
				Next
			</button>
		</div>
	);
}

function FormDebuggerPanel({
	onClose,
	showStepDetails,
	showFormState,
	showDerived,
}: { onClose: () => void } & Required<Omit<FormDebuggerProps, 'defaultOpen'>>) {
	const { formState } = useFormContext();
	const formValues = useWatch();
	const runtime = useFormRuntime();
	const derivationIds = (runtime.config.derivations ?? []).map(({ id }) => id);
	const view = useOptionalViewContext();

	const steps = view?.steps ?? [];
	const currentStep = view?.currentStepIndex ?? 0;
	const totalSteps = steps.length;
	const navigation = view?.navigation;
	const isMultiStep = totalSteps > 1;

	return (
		<div className="form-debugger__panel">
			<DebuggerHeader
				title={view?.form.title ?? 'Form Debugger'}
				currentStep={currentStep}
				totalSteps={totalSteps}
				onClose={onClose}
			/>
			<div className="form-debugger__content">
				{isMultiStep && <DebuggerProgress currentStep={currentStep} totalSteps={totalSteps} />}
				{isMultiStep && steps.length > 0 && (
					<DebuggerSteps steps={steps} currentStep={currentStep} showDetails={showStepDetails} />
				)}
				{showFormState && (
					<DebuggerFormState
						formState={formState}
						formValues={formValues}
						submissionStatus={formState.submission.status}
						invalidSteps={steps.filter(({ isInvalid }) => isInvalid).map(({ id }) => id)}
					/>
				)}
				{showDerived && derivationIds.length > 0 && <DebuggerDerived ids={derivationIds} runtime={runtime} />}
			</div>
			{isMultiStep && navigation ? (
				<DebuggerNav steps={steps} currentStep={currentStep} navigation={navigation} />
			) : null}
		</div>
	);
}

/**
 * Opt-in dev tool. Mount it as a child of `FormRenderer` to inspect values,
 * errors, and multi-step state:
 *
 * ```tsx
 * <FormRenderer config={config} engine={engine}>
 *   <FormDebugger />
 * </FormRenderer>
 * ```
 *
 * Nothing in the library mounts this for you, so it stays out of production
 * bundles unless you import it.
 */
export function FormDebugger({
	defaultOpen = false,
	showStepDetails = true,
	showFormState = true,
	showDerived = true,
}: FormDebuggerProps = {}) {
	const [isExpanded, setIsExpanded] = useState(defaultOpen);
	const panelRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!isExpanded) return;

		const handleClickOutside = (event: MouseEvent) => {
			if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
				setIsExpanded(false);
			}
		};

		document.addEventListener('mousedown', handleClickOutside);
		return () => document.removeEventListener('mousedown', handleClickOutside);
	}, [isExpanded]);

	if (typeof document === 'undefined') return null;

	return createPortal(
		<div className="form-debugger">
			<div
				ref={panelRef}
				className={`form-debugger__widget ${isExpanded ? 'form-debugger__widget--expanded' : ''}`}
			>
				{!isExpanded ? (
					<button
						type="button"
						onClick={() => setIsExpanded(true)}
						className="form-debugger__fab"
						aria-label="Open form debugger"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="20"
							height="20"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
							aria-hidden="true"
						>
							<path d="m8 6 4-4 4 4" />
							<path d="M12 2v10.3a4 4 0 0 1-1.172 2.872L4 22" />
							<path d="m20 22-5-5" />
						</svg>
					</button>
				) : (
					<FormDebuggerPanel
						onClose={() => setIsExpanded(false)}
						showStepDetails={showStepDetails}
						showFormState={showFormState}
						showDerived={showDerived}
					/>
				)}
			</div>
		</div>,
		document.body,
	);
}
