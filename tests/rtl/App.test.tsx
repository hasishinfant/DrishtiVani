import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../src/App.tsx';
import { db, deleteAllLocalData, initializeAppStorage } from '../../src/db/database.ts';

describe('DrishtiVani Low-Vision UI, Verdicts, Reminders & Data Deletion', () => {
  beforeEach(async () => {
    cleanup();
    await deleteAllLocalData();
    await initializeAppStorage();
    // deleteAllLocalData clears localStorage; start on the main screen unless a test opts into the intro
    window.localStorage.setItem('drishtivani.introSeen', '1');

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ ok: true, mode: 'demo_only', hasGemini: false, hasSarvam: false }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  });

  it('explains the problem and innovation on first visit and runs a sample strip in one tap', async () => {
    window.localStorage.removeItem('drishtivani.introSeen');
    const user = userEvent.setup();
    render(<App />);

    const intro = screen.getByTestId('judge-intro');
    expect(intro).toHaveTextContent('The problem');
    expect(intro).toHaveTextContent('Core innovation');
    expect(intro).toHaveTextContent('AI never decides safety');

    await user.click(screen.getByTestId('intro-scenario-wrong-strength-red'));
    await waitFor(() => {
      expect(screen.queryByTestId('judge-intro')).not.toBeInTheDocument();
      expect(screen.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'red');
      // The sample strip's question is shown as what the elder asked
      expect(screen.getByTestId('asked-question')).toHaveTextContent('Is this my evening diabetes tablet?');
    });
    expect(window.localStorage.getItem('drishtivani.introSeen')).toBe('1');

    // The About button reopens it
    await user.click(screen.getByTestId('about-btn'));
    expect(screen.getByTestId('judge-intro')).toBeInTheDocument();

    // Unique feature: on the prescription, but the wrong time -> "Not now", naming the right medicine
    await user.click(screen.getByTestId('intro-scenario-wrong-time-red'));
    await waitFor(() => {
      const card = screen.getByTestId('verdict-card');
      expect(card).toHaveAttribute('data-verdict', 'red');
      expect(card).toHaveTextContent('Not Now — Wrong Time');
      expect(screen.getByTestId('verdict-explanation')).toHaveTextContent(
        'Amlopress 5 is your morning medicine, not your night medicine',
      );
      expect(screen.getByTestId('verdict-explanation')).toHaveTextContent('Your night medicine is Glycomet-SR 500');
    });
  });

  it('Family Alert: saved contact gets a WhatsApp message in their language on a red verdict', async () => {
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByTestId('caregiver-drawer-toggle'));
    await user.type(screen.getByTestId('family-name-input'), 'Ravi');
    await user.type(screen.getByTestId('family-phone-input'), '98765 43210');
    await user.click(screen.getByTestId('family-lang-kn-IN'));
    await user.click(screen.getByTestId('family-save-btn'));
    await waitFor(() => expect(screen.getByTestId('family-save-btn')).toHaveTextContent('Saved'));

    await user.click(screen.getByTestId('demo-scenario-wrong-strength-red'));
    await waitFor(() => expect(screen.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'red'));
    await user.click(screen.getByTestId('family-alert-btn'));

    expect(openSpy).toHaveBeenCalledTimes(1);
    const url = String(openSpy.mock.calls[0][0]);
    expect(url.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toContain('ದೃಷ್ಟಿವಾಣಿ ಕುಟುಂಬ ಎಚ್ಚರಿಕೆ');
    openSpy.mockRestore();
  });

  it('keeps Elder Home Screen clean and switches languages inside Caregiver modal', async () => {
    const user = userEvent.setup();
    render(<App />);

    const micBtn = screen.getByTestId('tap-and-speak-btn');
    expect(micBtn).toBeInTheDocument();
    expect(micBtn.className).toContain('min-h-[112px]');
    expect(screen.getByTestId('tonights-schedule-btn')).toBeInTheDocument();

    // Debug badges and external-AI clutter are hidden from the Elder Home Screen by default
    expect(screen.queryByTestId('turn-state-badge')).not.toBeInTheDocument();

    // Open top-right Caregiver & Demo modal to switch language and verify external-AI disclosure
    await user.click(screen.getByTestId('caregiver-drawer-toggle'));
    expect(screen.getByTestId('external-ai-banner')).toBeInTheDocument();

    await user.click(screen.getByTestId('lang-btn-kn-IN'));
    await waitFor(() => {
      expect(screen.getByText('ದೃಷ್ಟಿವಾಣಿ')).toBeInTheDocument();
      expect(screen.getByTestId('tap-and-speak-btn')).toHaveTextContent('ಒತ್ತಿ ಮಾತನಾಡಿ');
    });
  });

  it('displays Green, Amber, and Red verdicts from Synthetic Demo Mode scenarios', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Scenario 1: Verified Match -> Green
    await user.click(screen.getByTestId('caregiver-drawer-toggle'));
    await user.click(screen.getByTestId('demo-scenario-verified-match'));
    await waitFor(() => {
      expect(screen.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'green');
      expect(screen.getByTestId('demo-mode-badge')).toBeInTheDocument();
    });

    // Scenario 2: Brand Swap -> Amber
    await user.click(screen.getByTestId('caregiver-drawer-toggle'));
    await user.click(screen.getByTestId('demo-scenario-brand-swap-amber'));
    await waitFor(() => {
      expect(screen.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'amber');
      expect(screen.getAllByText(/registered pharmacist/i).length).toBeGreaterThan(0);
    });

    // Scenario 3: Cut Strip Missing Expiry -> Red
    await user.click(screen.getByTestId('caregiver-drawer-toggle'));
    await user.click(screen.getByTestId('demo-scenario-cut-strip-red'));
    await waitFor(() => {
      expect(screen.getByTestId('verdict-card')).toHaveAttribute('data-verdict', 'red');
      expect(screen.getByTestId('verdict-card')).toHaveTextContent(/Expiry Date Not Visible/i);
    });
  });

  it('requires explicit confirmation before saving a prescription reminder to Dexie', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByTestId('caregiver-drawer-toggle'));
    await user.click(screen.getByTestId('demo-scenario-prescription-reminder'));

    await waitFor(() => {
      expect(screen.getByTestId('reminder-confirmation-box')).toBeInTheDocument();
    });

    // Not saved before explicit confirmation
    expect(await db.reminders.count()).toBe(0);

    await user.click(screen.getByTestId('confirm-reminder-btn'));

    await waitFor(async () => {
      expect(screen.getByTestId('reminder-saved-feedback')).toBeInTheDocument();
      expect(await db.reminders.count()).toBe(1);
    });
  });

  it('deletes all local Dexie prescriptions, reminders, and preferences on one-tap erase', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(async () => {
      expect(await db.prescriptions.count()).toBeGreaterThan(0);
    });

    await user.click(screen.getByTestId('caregiver-drawer-toggle'));
    await user.click(screen.getByTestId('delete-all-data-btn'));
    await user.click(screen.getByTestId('confirm-delete-all-data-btn'));

    await waitFor(async () => {
      expect(screen.getByTestId('data-deleted-banner')).toBeInTheDocument();
      expect(await db.prescriptions.count()).toBe(0);
      expect(await db.reminders.count()).toBe(0);
      expect(await db.preferences.count()).toBe(0);
    });
  });
});
