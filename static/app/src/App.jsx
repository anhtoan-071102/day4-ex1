import { useState, useEffect } from 'react';
import { invoke, events } from '@forge/bridge';

/**
 * Main App component for the Jira Issue Panel.
 *
 * This component:
 *   1. On mount: calls the backend resolver to fetch the issue's labels.
 *   2. Listens for JIRA_ISSUE_CHANGED events so the labels refresh
 *      automatically whenever a user edits the issue (e.g. adds/removes a label).
 *   3. Cleans up the event subscription when the component unmounts.
 *
 * Data flow:
 *   App.jsx  --invoke('fetchLabels')--> src/index.js (resolver)
 *            <--  string[]          --  Jira REST API /rest/api/3/issue/{key}
 */
function App() {
  // labels: null = still loading, [] = loaded but empty, string[] = has labels
  const [labels, setLabels] = useState(null);
  const [error, setError] = useState(null);

  /**
   * Calls the 'fetchLabels' resolver defined in src/index.js.
   * invoke() communicates through Forge's sandboxed bridge — it cannot
   * make direct HTTP calls to Jira, only the backend resolver can.
   */
  const loadLabels = async () => {
    try {
      // invoke() returns a Promise that resolves with the resolver's return value.
      const result = await invoke('fetchLabels');
      setLabels(result);
    } catch (err) {
      console.error('Failed to load labels:', err);
      setError('Could not load labels. Please try refreshing.');
    }
  };

  useEffect(() => {
    // Initial data fetch when the panel first opens.
    loadLabels();

    /**
     * Subscribe to JIRA_ISSUE_CHANGED — fired whenever the Jira issue is
     * updated (fields changed, labels added/removed, etc.).
     *
     * events.on() returns Promise<Subscription>. We capture the promise so
     * we can unsubscribe when the component unmounts to avoid memory leaks.
     *
     * Subscription type: { unsubscribe: () => void }
     */
    const subscriptionPromise = events.on('JIRA_ISSUE_CHANGED', () => {
      loadLabels();
    });

    // Cleanup: runs when the component unmounts (e.g. user navigates away).
    return () => {
      subscriptionPromise.then((subscription) => {
        subscription.unsubscribe();
      });
    };
  }, []); // Empty dependency array = run once on mount

  /* ----- Render states ----- */

  if (error) {
    return (
      <div style={styles.errorBox}>
        <strong>Error:</strong> {error}
      </div>
    );
  }

  if (labels === null) {
    return <div style={styles.loading}>Loading labels...</div>;
  }

  return (
    <div style={styles.container}>
      <h4 style={styles.heading}>Issue Labels</h4>

      {labels.length === 0 ? (
        <p style={styles.empty}>No labels have been added to this issue.</p>
      ) : (
        /* Render each label as a simple pill/badge */
        <div style={styles.labelList}>
          {labels.map((label) => (
            <span key={label} style={styles.label}>
              {label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Inline styles keep the component self-contained — no CSS file to import.
 * These mirror Atlassian's design tokens for a consistent look inside Jira.
 */
const styles = {
  container: {
    padding: '4px 0',
  },
  heading: {
    margin: '0 0 8px 0',
    fontSize: '12px',
    fontWeight: 600,
    textTransform: 'uppercase',
    color: '#5e6c84',
    letterSpacing: '0.04em',
  },
  labelList: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '4px',
  },
  label: {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: '3px',
    backgroundColor: '#dfe1e6',
    color: '#172b4d',
    fontSize: '12px',
    fontWeight: 500,
  },
  empty: {
    margin: 0,
    color: '#5e6c84',
    fontSize: '13px',
  },
  loading: {
    color: '#5e6c84',
    fontSize: '13px',
  },
  errorBox: {
    padding: '8px',
    backgroundColor: '#ffebe6',
    border: '1px solid #ff5630',
    borderRadius: '3px',
    color: '#bf2600',
    fontSize: '13px',
  },
};

export default App;