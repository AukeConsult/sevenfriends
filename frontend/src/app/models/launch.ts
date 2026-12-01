/** What the Android app says about a notification that was tapped (MainActivity.java): taken from the data of the push. */
export interface Launch {
  /** the page the push is about, a path such as `/friends/abc?incircle=friends` */
  url: string;
  /** the id of the event: `message-<message id>` for a new message */
  id: string;
  title?: string;
}
