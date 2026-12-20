# 전체 ERD (데이터베이스 표 53개)

운영 D1(SQLite)의 표와 관계다. `backend/migrations`의 0001~0047을 처음부터 적용한 결과에서 뽑았다(2026-12-20).

- PK = 기본 키, FK = 다른 표를 가리키는 칸. 관계는 모두 하나에 여러 개(1:N)로 읽는다. PK가 곧 FK인 표(`blog_profiles` 등)는 1:1이다.
- 실제 `REFERENCES`(외래 키 제약)를 건 칸은 8개다: `dm_messages.room_id`, `neighbors.group_id`, `operator_note_recipients.note_id`, `post_category_notices.post_id`, `post_opinions.post_id`, `post_tags.post_id`, `user_managers.user_id`, `user_sanctions.user_id`. 나머지는 앱이 같은 규칙으로 지키는 논리 관계다.
- `idempotency_keys`, `api_errors`, `place_*`처럼 다른 표와 이어지지 않는 표도 함께 적었다.

| 묶음 | 표 수 | 표 |
| --- | --- | --- |
| 회원 · 블로그 | 8 | `users`, `blog_profiles`, `blog_settings`, `blog_members`, `user_managers`, `user_sanctions`, `user_blocks`, `user_publish_defaults` |
| 글 · 분류 | 12 | `posts`, `post_revisions`, `post_tags`, `post_media`, `media`, `post_reads`, `categories`, `category_trees`, `category_removals`, `post_category_notices`, `post_schedule_cancels`, `blog_topics` |
| 댓글 · 반응 | 7 | `comments`, `comment_likes`, `comment_spam_filters`, `post_opinions`, `post_likes`, `bookmarks`, `guestbook` |
| 이웃 · 알림 · 채팅 | 6 | `neighbors`, `neighbor_groups`, `notifications`, `dm_rooms`, `dm_messages`, `dm_admin_log` |
| 홈 꾸미기 | 7 | `home_sections`, `home_collections`, `home_collection_posts`, `home_featured`, `hidden_topics`, `monthly_blog_picks`, `monthly_blog_pick_months` |
| 운영 · 신고 · 문의 | 9 | `reports`, `banned_words`, `operator_notes`, `operator_note_recipients`, `support_threads`, `support_messages`, `site_issues`, `site_issue_comments`, `site_settings` |
| 공통 기반 | 4 | `idempotency_keys`, `api_errors`, `place_api_usage`, `place_route_cache` |

## 회원 · 블로그

```mermaid
erDiagram
  users {
    text id PK
    text email
    text password_hash
    text google_id
    text role
    text created_at
    text updated_at
    text login_id
    text nickname
    text theme
  }
  blog_profiles {
    text user_id PK,FK
    text title
    text intro
    integer revision
    text updated_at
    text avatar_media_id FK
    text cover_media_id FK
    text icon_media_id FK
    text favicon_media_id FK
    text phone
    integer phone_public
    text phone_consented_at
    text sections
    text default_view
  }
  blog_settings {
    text user_id PK,FK
    text settings
    integer revision
    text updated_at
  }
  blog_members {
    text blog_id PK,FK
    text user_id PK,FK
    text role
    text status
    text invited_at
    text joined_at
  }
  user_managers {
    text user_id PK,FK
    text created_by FK
    text created_at
  }
  user_sanctions {
    text user_id PK,FK
    text kind
    text reason
    integer days
    text until
    text created_by FK
    text created_at
  }
  user_blocks {
    text blocker_id PK,FK
    text blocked_id PK,FK
    text created_at
  }
  user_publish_defaults {
    text user_id PK,FK
    text category_id FK
    text topic
    text visibility
    text options
    text updated_at
  }
  users ||--o{ blog_members : "blog_id"
  users ||--o{ blog_members : "user_id"
  users ||--o| blog_profiles : "user_id"
  media ||--o{ blog_profiles : "avatar_media_id"
  media ||--o{ blog_profiles : "cover_media_id"
  media ||--o{ blog_profiles : "icon_media_id"
  media ||--o{ blog_profiles : "favicon_media_id"
  users ||--o| blog_settings : "user_id"
  users ||--o{ user_blocks : "blocker_id"
  users ||--o{ user_blocks : "blocked_id"
  users ||--o| user_managers : "user_id"
  users ||--o{ user_managers : "created_by"
  users ||--o| user_publish_defaults : "user_id"
  categories ||--o{ user_publish_defaults : "category_id"
  users ||--o| user_sanctions : "user_id"
  users ||--o{ user_sanctions : "created_by"
```

## 글 · 분류

```mermaid
erDiagram
  posts {
    text id PK
    text author_id FK
    text title
    text slug
    text content
    text plain_text
    text status
    text visibility
    text category_id FK
    text topic
    integer allow_comment
    integer allow_like
    integer allow_search
    integer allow_share
    integer allow_external
    integer is_notice
    text cover_photo_id FK
    text publish_at
    text published_at
    integer revision
    text created_at
    text updated_at
    text deleted_at
    integer admin_locked
    text password_hash
    text kind
  }
  post_revisions {
    text post_id PK,FK
    integer revision PK
    text title
    text doc
    text created_at
  }
  post_tags {
    text post_id PK,FK
    text tag PK
  }
  post_media {
    text post_id PK,FK
    text media_id PK,FK
  }
  media {
    text id PK
    text owner_id FK
    text post_id FK
    text kind
    text mime
    integer bytes
    text file_name
    text storage_key
    integer width
    integer height
    text edited_from
    text created_at
    text unused_since
  }
  post_reads {
    integer id PK
    text post_id FK
    text blog_id FK
    text viewer_id FK
    text referrer
    text created_at
    text device
  }
  categories {
    text id PK
    text user_id FK
    text parent_id FK
    text name
    integer position
    text created_at
  }
  category_trees {
    text user_id PK,FK
    integer revision
    text updated_at
  }
  category_removals {
    text id PK
    text name
    text reason
    integer post_count
    text removed_by FK
    text removed_at
  }
  post_category_notices {
    text post_id PK,FK
    text name
    text reason
    text created_at
  }
  post_schedule_cancels {
    text id PK
    text post_id FK
    text author_id FK
    text admin_id FK
    text title
    text publish_at
    text reason
    text created_at
  }
  blog_topics {
    text name PK
    integer grp
    integer position
    text created_at
  }
  users ||--o{ categories : "user_id"
  categories ||--o{ categories : "parent_id"
  users ||--o{ category_removals : "removed_by"
  users ||--o| category_trees : "user_id"
  users ||--o{ media : "owner_id"
  posts ||--o{ media : "post_id"
  posts ||--o| post_category_notices : "post_id"
  posts ||--o{ post_media : "post_id"
  media ||--o{ post_media : "media_id"
  posts ||--o{ post_reads : "post_id"
  users ||--o{ post_reads : "blog_id"
  users ||--o{ post_reads : "viewer_id"
  posts ||--o{ post_revisions : "post_id"
  posts ||--o{ post_schedule_cancels : "post_id"
  users ||--o{ post_schedule_cancels : "author_id"
  users ||--o{ post_schedule_cancels : "admin_id"
  posts ||--o{ post_tags : "post_id"
  users ||--o{ posts : "author_id"
  categories ||--o{ posts : "category_id"
  media ||--o{ posts : "cover_photo_id"
```

## 댓글 · 반응

```mermaid
erDiagram
  comments {
    text id PK
    text post_id FK
    text user_id FK
    text parent_id FK
    text text
    text created_at
    text updated_at
    text deleted_at
    text deleted_by
    text spam
  }
  comment_likes {
    text comment_id PK,FK
    text user_id PK,FK
    text created_at
  }
  comment_spam_filters {
    text user_id PK,FK
    text filters
    text updated_at
  }
  post_opinions {
    text id PK
    text post_id FK
    text user_id FK
    text parent_id FK
    text quote
    text before_text
    text after_text
    text text
    text created_at
    text deleted_at
    text deleted_by
    text spam
  }
  post_likes {
    text post_id PK,FK
    text user_id PK,FK
    text created_at
  }
  bookmarks {
    text user_id PK,FK
    text post_id PK,FK
    text created_at
  }
  guestbook {
    text id PK
    text blog_id FK
    text user_id FK
    text text
    text created_at
    text deleted_at
    text deleted_by
  }
  users ||--o{ bookmarks : "user_id"
  posts ||--o{ bookmarks : "post_id"
  comments ||--o{ comment_likes : "comment_id"
  users ||--o{ comment_likes : "user_id"
  users ||--o| comment_spam_filters : "user_id"
  posts ||--o{ comments : "post_id"
  users ||--o{ comments : "user_id"
  comments ||--o{ comments : "parent_id"
  users ||--o{ guestbook : "blog_id"
  users ||--o{ guestbook : "user_id"
  posts ||--o{ post_likes : "post_id"
  users ||--o{ post_likes : "user_id"
  posts ||--o{ post_opinions : "post_id"
  users ||--o{ post_opinions : "user_id"
  post_opinions ||--o{ post_opinions : "parent_id"
```

## 이웃 · 알림 · 채팅

```mermaid
erDiagram
  neighbors {
    text user_id PK,FK
    text target_id PK,FK
    text group_id FK
    text created_at
  }
  neighbor_groups {
    text id PK
    text user_id FK
    text name
    text created_at
  }
  notifications {
    text id PK
    text user_id FK
    text kind
    text actor_id FK
    text post_id FK
    integer read
    text created_at
  }
  dm_rooms {
    text id PK
    text user_a_id FK
    text user_b_id FK
    text last_message_at
    text last_message_preview
    text a_hidden_at
    text b_hidden_at
    text a_last_read_at
    text b_last_read_at
    integer admin_blocked
    text created_at
  }
  dm_messages {
    text id PK
    text room_id FK
    text sender_id FK
    text kind
    text body
    text post_id FK
    text created_at
  }
  dm_admin_log {
    text id PK
    text admin_id FK
    text room_id FK
    text action
    text reason
    text created_at
  }
  users ||--o{ dm_admin_log : "admin_id"
  dm_rooms ||--o{ dm_admin_log : "room_id"
  dm_rooms ||--o{ dm_messages : "room_id"
  users ||--o{ dm_messages : "sender_id"
  posts ||--o{ dm_messages : "post_id"
  users ||--o{ dm_rooms : "user_a_id"
  users ||--o{ dm_rooms : "user_b_id"
  users ||--o{ neighbor_groups : "user_id"
  users ||--o{ neighbors : "user_id"
  users ||--o{ neighbors : "target_id"
  neighbor_groups ||--o{ neighbors : "group_id"
  users ||--o{ notifications : "user_id"
  users ||--o{ notifications : "actor_id"
  posts ||--o{ notifications : "post_id"
```

## 홈 꾸미기

```mermaid
erDiagram
  home_sections {
    text key PK
    integer position
    integer visible
    text updated_by FK
    text updated_at
  }
  home_collections {
    text id PK
    text kind
    text title
    text lead
    integer position
    text created_by FK
    text updated_at
  }
  home_collection_posts {
    text collection_id PK,FK
    text post_id PK,FK
    integer position
  }
  home_featured {
    text post_id PK,FK
    integer position
    text picked_by FK
    text picked_at
  }
  hidden_topics {
    text topic PK
    text hidden_by FK
    text hidden_at
  }
  monthly_blog_picks {
    text month PK
    text user_id PK,FK
    integer position
    text picked_by FK
    text picked_at
  }
  monthly_blog_pick_months {
    text month PK
    text updated_by FK
    text updated_at
  }
  users ||--o{ hidden_topics : "hidden_by"
  home_collections ||--o{ home_collection_posts : "collection_id"
  posts ||--o{ home_collection_posts : "post_id"
  users ||--o{ home_collections : "created_by"
  posts ||--o| home_featured : "post_id"
  users ||--o{ home_featured : "picked_by"
  users ||--o{ home_sections : "updated_by"
  users ||--o{ monthly_blog_pick_months : "updated_by"
  users ||--o{ monthly_blog_picks : "user_id"
  users ||--o{ monthly_blog_picks : "picked_by"
```

## 운영 · 신고 · 문의

```mermaid
erDiagram
  reports {
    text id PK
    text reporter_id FK
    text target_type
    text target_id
    text reason
    text detail
    text status
    text resolved_by FK
    text resolved_at
    text resolve_reason
    text created_at
    integer is_opinion
  }
  banned_words {
    text word PK
    text created_by FK
    text created_at
  }
  operator_notes {
    text id PK
    text sender_id FK
    text title
    text body
    text created_at
  }
  operator_note_recipients {
    text note_id PK,FK
    text user_id PK,FK
    text read_at
  }
  support_threads {
    text id PK
    text user_id FK
    text subject
    text status
    text created_at
    text last_message_at
    text user_read_at
    text staff_read_at
  }
  support_messages {
    text id PK
    text thread_id FK
    text author_id FK
    integer from_staff
    text body
    text created_at
  }
  site_issues {
    text id PK
    text author_id FK
    text title
    text body
    integer comments_allowed
    text created_at
    text updated_at
    text deleted_at
    integer pinned
  }
  site_issue_comments {
    text id PK
    text issue_id FK
    text author_id FK
    text body
    text created_at
    text deleted_at
  }
  site_settings {
    integer id PK
    text service_intro
    text operator_name
    text contact_email
    text privacy_officer
    text privacy_email
    text site_description
    text share_image_id FK
    text updated_by FK
    text updated_at
  }
  users ||--o{ banned_words : "created_by"
  operator_notes ||--o{ operator_note_recipients : "note_id"
  users ||--o{ operator_note_recipients : "user_id"
  users ||--o{ operator_notes : "sender_id"
  users ||--o{ reports : "reporter_id"
  users ||--o{ reports : "resolved_by"
  site_issues ||--o{ site_issue_comments : "issue_id"
  users ||--o{ site_issue_comments : "author_id"
  users ||--o{ site_issues : "author_id"
  media ||--o{ site_settings : "share_image_id"
  users ||--o{ site_settings : "updated_by"
  support_threads ||--o{ support_messages : "thread_id"
  users ||--o{ support_messages : "author_id"
  users ||--o{ support_threads : "user_id"
```

## 공통 기반

```mermaid
erDiagram
  idempotency_keys {
    text user_id PK,FK
    text idem_key PK
    text request_hash
    integer status
    text response
    text created_at
  }
  api_errors {
    integer id PK
    text method
    text path
    integer status
    text created_at
  }
  place_api_usage {
    text provider PK
    text period_kind PK
    text period_key PK
    integer call_count
  }
  place_route_cache {
    text key PK
    text result
    text created_at
  }
  users ||--o{ idempotency_keys : "user_id"
```
