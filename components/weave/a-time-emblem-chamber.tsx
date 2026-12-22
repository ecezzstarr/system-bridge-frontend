import styles from './a-time-operations.module.css'

/** Uses the official first-party Blue/Red emblem, not a rendered mockup. */
export function ATimeEmblemChamber(){
  return <span aria-hidden="true" className={styles.chamber}><img src="/weave-app-icons/presence-20261222-192.png" width={64} height={64} alt=""/></span>
}
