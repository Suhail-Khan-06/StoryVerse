import { fireEvent, render, screen } from '@testing-library/react-native';

import { signalGraph, signalStory } from '@/test/fixtures';

import { ChoiceOverlay } from '../ChoiceOverlay';
import { EndingPanel } from '../EndingPanel';
import { PlayerTopBar } from '../PlayerControls';

const scene = signalGraph.scenes['signal-01']!;

describe('ChoiceOverlay', () => {
  it('shows the decision prompt and every choice as a button', async () => {
    await render(<ChoiceOverlay prompt={scene.decisionPrompt} choices={scene.choices} onChoose={() => true} reducedMotion />);
    expect(screen.getByText(scene.decisionPrompt!)).toBeOnTheScreen();
    for (const c of scene.choices) {
      expect(screen.getByRole('button', { name: new RegExp(c.label) })).toBeOnTheScreen();
    }
  });

  it('locks after the first accepted choice (rapid taps)', async () => {
    const onChoose = jest.fn(() => true);
    await render(<ChoiceOverlay choices={scene.choices} onChoose={onChoose} reducedMotion />);
    await fireEvent.press(screen.getByTestId('choice-signal-01-investigate'));
    await fireEvent.press(screen.getByTestId('choice-signal-01-investigate'));
    await fireEvent.press(screen.getByTestId('choice-signal-01-escape'));
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith('signal-01-investigate');
  });

  it('unlocks when the engine rejects a choice', async () => {
    const onChoose = jest.fn().mockReturnValueOnce(false).mockReturnValue(true);
    await render(<ChoiceOverlay choices={scene.choices} onChoose={onChoose} reducedMotion />);
    await fireEvent.press(screen.getByTestId('choice-signal-01-escape'));
    await fireEvent.press(screen.getByTestId('choice-signal-01-escape'));
    expect(onChoose).toHaveBeenCalledTimes(2);
  });
});

describe('EndingPanel', () => {
  const props = { endingTitle: 'First Contact', endings: signalStory.endings, onRestart: jest.fn(), onDetails: jest.fn(), onDiscover: jest.fn(), reducedMotion: true };

  it('names the ending and hides undiscovered titles', async () => {
    await render(<EndingPanel {...props} discovered={['signal-ending-contact']} />);
    expect(screen.getByTestId('ending-title')).toHaveTextContent('First Contact');
    expect(screen.getByText('Undiscovered ending')).toBeOnTheScreen();
    expect(screen.queryByText('The Lost Transmission')).toBeNull();
    expect(screen.getByText(/1 ending is still out there/)).toBeOnTheScreen();
  });

  it('celebrates when every ending is found and wires its actions', async () => {
    await render(<EndingPanel {...props} discovered={['signal-ending-contact', 'signal-ending-lost']} />);
    expect(screen.getByText('You have discovered every ending in this story.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('ending-restart'));
    await fireEvent.press(screen.getByTestId('ending-details'));
    await fireEvent.press(screen.getByTestId('ending-discover'));
    expect(props.onRestart).toHaveBeenCalledTimes(1);
    expect(props.onDetails).toHaveBeenCalledTimes(1);
    expect(props.onDiscover).toHaveBeenCalledTimes(1);
  });
});

describe('PlayerTopBar', () => {
  it('exposes back and an accessible mute toggle', async () => {
    const onBack = jest.fn();
    const onToggleMute = jest.fn();
    const { rerender } = await render(<PlayerTopBar storyTitle="The Signal" sceneTitle="Strange Pattern" muted={false} onBack={onBack} onToggleMute={onToggleMute} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Mute' }));
    expect(onBack).toHaveBeenCalled();
    expect(onToggleMute).toHaveBeenCalled();
    await rerender(<PlayerTopBar storyTitle="The Signal" sceneTitle="Strange Pattern" muted onBack={onBack} onToggleMute={onToggleMute} />);
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeOnTheScreen();
  });
});
