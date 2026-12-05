# Current security findings (read-only, nothing changed)

The saved scan has **20 findings**, not 6: 3 critical, 10 warnings, 7 info. The "6" on the publish screen likely counts only part of them.

## 1. Anyone can read every record in game_scores

- Severity: Critical
- ID: `lov_db_rls_tautology_permissive_v1_8284126e0f773d18`
- Refers to: `public|game_scores`
- Description: An access rule on game_scores lets anyone read every record in it, with no limit on which ones they can see.

## 2. An access rule on guest_scores lets everything through

- Severity: Critical
- ID: `lov_db_rls_tautology_permissive_v1_eedd3aa91b6528f1`
- Refers to: `public|guest_scores`
- Description: An access rule on guest_scores lets the people it covers read every record in it, but other limits on it decide what they can actually reach.

## 3. A rule lets whoever signs up download files in profile-media

- Severity: Critical
- ID: `lov_db_storage_objects_owner_unbound_v1_d8297b4dc4843c1e`
- Refers to: `storage|objects|View own or permitted profile media`
- Description: On its own, this file storage rule lets whoever signs up download the files it covers in profile-media regardless of who uploaded them.

## 4. People can choose a password that is already leaked

- Severity: Warning
- ID: `lov_db_auth_leaked_password_protection_v1`
- Refers to: `whole project (sign-in setting)`
- Description: Your app does not check new or changed passwords against known leaks, so people can pick passwords that attackers already have on their lists.

## 5. Caller input shapes the commands admin_search_leads runs

- Severity: Warning
- ID: `lov_db_function_definer_executable_v1_9f1c8ede3630967e`
- Refers to: `public|admin_search_leads|text,text,text,text,int4,int4,date,date,text,text`
- Description: The function admin_search_leads assembles database commands from what whoever signs up passes in, so a crafted value can change what it runs.

## 6. Function move_to_dlq could run someone else's code

- Severity: Warning
- ID: `lov_db_function_search_path_mutable_v1_5ef4abd480f414df`
- Refers to: `public|move_to_dlq|text,text,int8,jsonb`
- Description: The database function move_to_dlq runs with its owner's permissions but does not pin where it looks things up, so someone who can add their own tables or functions could make it run their code.

## 7. Function read_email_batch could run someone else's code

- Severity: Warning
- ID: `lov_db_function_search_path_mutable_v1_8eae1cb03578df02`
- Refers to: `public|read_email_batch|text,int4,int4`
- Description: The database function read_email_batch runs with its owner's permissions but does not pin where it looks things up, so someone who can add their own tables or functions could make it run their code.

## 8. Function enqueue_email could run someone else's code

- Severity: Warning
- ID: `lov_db_function_search_path_mutable_v1_e5a95517a33a948d`
- Refers to: `public|enqueue_email|text,jsonb`
- Description: The database function enqueue_email runs with its owner's permissions but does not pin where it looks things up, so someone who can add their own tables or functions could make it run their code.

## 9. Function delete_email could run someone else's code

- Severity: Warning
- ID: `lov_db_function_search_path_mutable_v1_ebfa8cf250d6fb90`
- Refers to: `public|delete_email|text,int8`
- Description: The database function delete_email runs with its owner's permissions but does not pin where it looks things up, so someone who can add their own tables or functions could make it run their code.

## 10. Anyone can add any record to game_feedback

- Severity: Warning
- ID: `lov_db_rls_tautology_permissive_v1_bf7a0911bd5cedf5`
- Refers to: `public|game_feedback`
- Description: An access rule on game_feedback lets anyone add any record to it without any check on what it contains.

## 11. Anyone can add any record to contact_submissions

- Severity: Warning
- ID: `lov_db_rls_tautology_permissive_v1_ebb15cae22a73444`
- Refers to: `public|contact_submissions`
- Description: An access rule on contact_submissions lets anyone add any record to it without any check on what it contains.

## 12. A rule lets anyone add files to contact-attachments

- Severity: Warning
- ID: `lov_db_storage_objects_owner_unbound_v1_6258666398d6e87e`
- Refers to: `storage|objects|Anyone can upload attachments`
- Description: On its own, this file storage rule lets anyone upload files into contact-attachments without keeping each person's uploads apart from other people's files.

## 13. A rule lets anyone add files to id-uploads

- Severity: Warning
- ID: `lov_db_storage_objects_owner_unbound_v1_da2e8d0ce80b01a1`
- Refers to: `storage|objects|Anyone can upload ID files`
- Description: On its own, this file storage rule lets anyone upload files into id-uploads without keeping each person's uploads apart from other people's files.

## 14. Anyone can add any record to analytics_events

- Severity: Info
- ID: `lov_db_rls_tautology_permissive_v1_1af2a0d0fc66b073`
- Refers to: `public|analytics_events`
- Description: An access rule on analytics_events lets anyone add any record to it without any check on what it contains.

## 15. Anyone can read every record in home_weather_settings

- Severity: Info
- ID: `lov_db_rls_tautology_permissive_v1_828f0db9b692320d`
- Refers to: `public|home_weather_settings`
- Description: An access rule on home_weather_settings lets anyone read every record in it, with no limit on which ones they can see.

## 16. Anyone can read every record in services

- Severity: Info
- ID: `lov_db_rls_tautology_permissive_v1_e84214287abaff5e`
- Refers to: `public|services`
- Description: An access rule on services lets anyone read every record in it, with no limit on which ones they can see.

## 17. A rule lets anyone list files in contact-attachments

- Severity: Info
- ID: `lov_db_storage_objects_owner_unbound_v1_89eeffb3bd24a244`
- Refers to: `storage|objects|Anyone can view attachments`
- Description: Files in contact-attachments are already public to anyone with a link, and this rule also lets anyone list the files it covers there.

## 18. A rule lets anyone list files in avatars

- Severity: Info
- ID: `lov_db_storage_objects_owner_unbound_v1_93064a4d9f19a1e7`
- Refers to: `storage|objects|Anyone can view avatars`
- Description: Files in avatars are already public to anyone with a link, and this rule also lets anyone list the files it covers there.

## 19. A rule lets anyone list files in permit-question-images

- Severity: Info
- ID: `lov_db_storage_objects_owner_unbound_v1_a34216499d4f9bdf`
- Refers to: `storage|objects|Anyone can view question images`
- Description: Files in permit-question-images are already public to anyone with a link, and this rule also lets anyone list the files it covers there.

## 20. A rule lets anyone list files in media

- Severity: Info
- ID: `lov_db_storage_objects_owner_unbound_v1_ecc86828288d9f3e`
- Refers to: `storage|objects|Anyone can view media files`
- Description: Files in media are already public to anyone with a link, and this rule also lets anyone list the files it covers there.

## Next step

Approving this does nothing by itself. Tell me which findings to fix or accept as intended (for example, public high scores).