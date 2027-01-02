# Changelog

## [0.8.0](https://github.com/UniPro-tech/Lume/compare/v0.7.9...v0.8.0) (2027-01-02)


### Features

* **events:** 配信ページを会場ページとしイベント一覧機能・イベント詳細ページと完全に分離 ([#82](https://github.com/UniPro-tech/Lume/issues/82)) ([65955cb](https://github.com/UniPro-tech/Lume/commit/65955cb010d5e14fbcf06f2c7cde12428af2dd3d))

## [0.7.9](https://github.com/UniPro-tech/Lume/compare/v0.7.8...v0.7.9) (2027-01-02)


### Bug Fixes

* **appearance:** 「司会」の後ろの区切り文字を追加 ([#78](https://github.com/UniPro-tech/Lume/issues/78)) ([f7373ee](https://github.com/UniPro-tech/Lume/commit/f7373ee6364077d731f6255eb27efb6e38000a3d))
* **appearance:** 「大会」ではなく「イベント」に名称を変更 ([#79](https://github.com/UniPro-tech/Lume/issues/79)) ([abc5859](https://github.com/UniPro-tech/Lume/commit/abc5859828412c3db91f5c5ef9d23a6dade83bfa))
* **layout:** ヘッダーの要素をどのページでも均等に並べる ([#81](https://github.com/UniPro-tech/Lume/issues/81)) ([821c5fa](https://github.com/UniPro-tech/Lume/commit/821c5faadebd0778cb24cc16974927d79c6b74ab))

## [0.7.8](https://github.com/UniPro-tech/Lume/compare/v0.7.7...v0.7.8) (2026-12-31)


### Bug Fixes

* update image digest workflow reference and add build parameters in update-manifests.yml ([99db48e](https://github.com/UniPro-tech/Lume/commit/99db48eecbad465ce754e3542cdbbf6159f9fa15))

## [0.7.7](https://github.com/UniPro-tech/Lume/compare/v0.7.6...v0.7.7) (2026-12-31)


### Bug Fixes

* update image digest workflow reference in update-manifests.yml ([6459661](https://github.com/UniPro-tech/Lume/commit/6459661762abf2645badd63f7f687113c29cfe4c))

## [0.7.6](https://github.com/UniPro-tech/Lume/compare/v0.7.5...v0.7.6) (2026-12-31)


### Bug Fixes

* update image digest workflow reference in update-manifests.yml ([ae2b535](https://github.com/UniPro-tech/Lume/commit/ae2b535a5da3afc27ad0fe82e989907cfb20be6d))

## [0.7.5](https://github.com/UniPro-tech/Lume/compare/v0.7.4...v0.7.5) (2026-12-31)


### Bug Fixes

* update trigger for Kubernetes manifests workflow to push on main branch ([05efc8d](https://github.com/UniPro-tech/Lume/commit/05efc8d625f8942c070eb28bba878869c68f9b88))

## [0.7.4](https://github.com/UniPro-tech/Lume/compare/v0.7.3...v0.7.4) (2026-12-30)


### Bug Fixes

* update image digest workflow reference in update-manifests.yml ([3d50243](https://github.com/UniPro-tech/Lume/commit/3d502439448e2273773bda072a8e6dfe9d7c2d11))

## [0.7.3](https://github.com/UniPro-tech/Lume/compare/v0.7.2...v0.7.3) (2026-12-30)


### Bug Fixes

* get-tags ワークフローの参照を更新 ([c998680](https://github.com/UniPro-tech/Lume/commit/c998680f7249667ea3bb166c9c61640eb5adcb67))

## [0.7.2](https://github.com/UniPro-tech/Lume/compare/v0.7.1...v0.7.2) (2026-12-30)


### Features

* add Tailwind CSS styles and configuration ([5ae2500](https://github.com/UniPro-tech/Lume/commit/5ae25005f64d95a2faa5dcb87dbd62aa1f3bd1f7))
* **art:** ロゴ画像を追加 ([#52](https://github.com/UniPro-tech/Lume/issues/52)) ([77b6764](https://github.com/UniPro-tech/Lume/commit/77b6764bf04310db49e7e14862e4c109408de911))
* **calendar:** 未ログインでも大会カレンダーを閲覧可能にする ([#55](https://github.com/UniPro-tech/Lume/issues/55)) ([021ea6e](https://github.com/UniPro-tech/Lume/commit/021ea6ef90e7725e528ee8c3910cec0cd358c266))
* DanmakuコンポーネントをStageに追加 ([a45835a](https://github.com/UniPro-tech/Lume/commit/a45835ad7e7fe5898429b6064236a0dd33467544))
* implement calendar functionality with scheduling and timezone h… ([#21](https://github.com/UniPro-tech/Lume/issues/21)) ([c6620ff](https://github.com/UniPro-tech/Lume/commit/c6620fff9c541c694a261a740838a2c92ebe8e99))
* Implement participant identity hashing and update media ticketing logic ([2647916](https://github.com/UniPro-tech/Lume/commit/2647916dc0d2b1360f2dfbbd55f5c9a003444107))
* venue で複数カレンダーに大会がある場合、最初の大会しか登壇登録できない ([#65](https://github.com/UniPro-tech/Lume/issues/65)) ([8ef7b04](https://github.com/UniPro-tech/Lume/commit/8ef7b047e16ff9321f1858469fed6d9f88143c21)), closes [#46](https://github.com/UniPro-tech/Lume/issues/46)
* マニフェストを更新するジョブを追加 ([cac3010](https://github.com/UniPro-tech/Lume/commit/cac30102664f7580426f805a426be7391e7101e3))
* 大会の権限移譲 ([#32](https://github.com/UniPro-tech/Lume/issues/32)) ([a69d440](https://github.com/UniPro-tech/Lume/commit/a69d4406938487844759512f12a28733818055d2)), closes [#30](https://github.com/UniPro-tech/Lume/issues/30)


### Bug Fixes

* debugのためにログを露出 ([0a310d6](https://github.com/UniPro-tech/Lume/commit/0a310d6d4f880f51b714f0da3eba193979d85b62))
* Kubernetes マニフェストを更新するワークフローを分離する ([300c479](https://github.com/UniPro-tech/Lume/commit/300c47913924cb517302f7cb344da08426c69e7f))
* log room failures and recovered panics ([c26943b](https://github.com/UniPro-tech/Lume/commit/c26943b44901c6827425de6c783f6edfc69a91d8))
* nodecgを消した ([e84ebd9](https://github.com/UniPro-tech/Lume/commit/e84ebd9c239c2a57e65997794dbfcf350a5bcfd3))
* nodecgを消した ([#24](https://github.com/UniPro-tech/Lume/issues/24)) ([e84ebd9](https://github.com/UniPro-tech/Lume/commit/e84ebd9c239c2a57e65997794dbfcf350a5bcfd3))
* persist settings before rendering and require secure room access ([b60a829](https://github.com/UniPro-tech/Lume/commit/b60a8298e5c0f105ed7b46c0a9153b47c68354ef))
* report OIDC failures without response payloads ([9b2a27a](https://github.com/UniPro-tech/Lume/commit/9b2a27ad3a78e1cafd1fcb8e2d65b4a5538bcdc7))
* **stage:** 誤って削除されていたdanmakuコンポーネントをstageに追加 ([#37](https://github.com/UniPro-tech/Lume/issues/37)) ([a45835a](https://github.com/UniPro-tech/Lume/commit/a45835ad7e7fe5898429b6064236a0dd33467544))
* update image digest workflow reference to latest commit ([48c7382](https://github.com/UniPro-tech/Lume/commit/48c73823f5f763642cb8948c4e1c5919ee78838a))
* ワークフローのステップを整理し、タグ取得とバージョン抽出を明確に分離 ([54cb96c](https://github.com/UniPro-tech/Lume/commit/54cb96c658011358ba85a7d0fc10203e5186853a))
* 司会欄にスペースもしくは区切り文字を ([#64](https://github.com/UniPro-tech/Lume/issues/64)) ([e5d5e43](https://github.com/UniPro-tech/Lume/commit/e5d5e4373649aa7c48073a1c8852b15e38705946))


### Miscellaneous Chores

* **deps:** update dependency @tanstack/react-query to v5.108.10 ([#40](https://github.com/UniPro-tech/Lume/issues/40)) ([8f80167](https://github.com/UniPro-tech/Lume/commit/8f80167b86181cb25a3510cd28872c1c0935ecc3))

## [0.7.1](https://github.com/UniPro-tech/Lume/compare/v0.7.0...v0.7.1) (2026-12-30)


### Bug Fixes

* Kubernetes マニフェストを更新するワークフローを分離する ([300c479](https://github.com/UniPro-tech/Lume/commit/300c47913924cb517302f7cb344da08426c69e7f))

## [0.7.0](https://github.com/UniPro-tech/Lume/compare/v0.6.1...v0.7.0) (2026-12-30)


### Features

* venue で複数カレンダーに大会がある場合、最初の大会しか登壇登録できない ([#65](https://github.com/UniPro-tech/Lume/issues/65)) ([8ef7b04](https://github.com/UniPro-tech/Lume/commit/8ef7b047e16ff9321f1858469fed6d9f88143c21)), closes [#46](https://github.com/UniPro-tech/Lume/issues/46)

## [0.6.1](https://github.com/UniPro-tech/Lume/compare/v0.6.0...v0.6.1) (2026-12-30)


### Bug Fixes

* 司会欄にスペースもしくは区切り文字を ([#64](https://github.com/UniPro-tech/Lume/issues/64)) ([e5d5e43](https://github.com/UniPro-tech/Lume/commit/e5d5e4373649aa7c48073a1c8852b15e38705946))

## [0.6.0](https://github.com/UniPro-tech/Lume/compare/v0.5.0...v0.6.0) (2026-12-30)


### Features

* マニフェストを更新するジョブを追加 ([cac3010](https://github.com/UniPro-tech/Lume/commit/cac30102664f7580426f805a426be7391e7101e3))

## [0.5.0](https://github.com/UniPro-tech/Lume/compare/v0.4.0...v0.5.0) (2026-12-30)


### Features

* **calendar:** 未ログインでも大会カレンダーを閲覧可能にする ([#55](https://github.com/UniPro-tech/Lume/issues/55)) ([021ea6e](https://github.com/UniPro-tech/Lume/commit/021ea6ef90e7725e528ee8c3910cec0cd358c266))

## [0.4.0](https://github.com/UniPro-tech/Lume/compare/v0.3.1...v0.4.0) (2026-12-29)


### Features

* **art:** ロゴ画像を追加 ([#52](https://github.com/UniPro-tech/Lume/issues/52)) ([77b6764](https://github.com/UniPro-tech/Lume/commit/77b6764bf04310db49e7e14862e4c109408de911))

## [0.3.1](https://github.com/UniPro-tech/Lume/compare/v0.3.0...v0.3.1) (2026-12-29)


### Bug Fixes

* debugのためにログを露出 ([0a310d6](https://github.com/UniPro-tech/Lume/commit/0a310d6d4f880f51b714f0da3eba193979d85b62))


### Miscellaneous Chores

* **deps:** update dependency @tanstack/react-query to v5.108.10 ([#40](https://github.com/UniPro-tech/Lume/issues/40)) ([8f80167](https://github.com/UniPro-tech/Lume/commit/8f80167b86181cb25a3510cd28872c1c0935ecc3))

## [0.3.0](https://github.com/UniPro-tech/Lume/compare/v0.2.0...v0.3.0) (2026-12-27)


### Features

* DanmakuコンポーネントをStageに追加 ([a45835a](https://github.com/UniPro-tech/Lume/commit/a45835ad7e7fe5898429b6064236a0dd33467544))
* 大会の権限移譲 ([#32](https://github.com/UniPro-tech/Lume/issues/32)) ([a69d440](https://github.com/UniPro-tech/Lume/commit/a69d4406938487844759512f12a28733818055d2)), closes [#30](https://github.com/UniPro-tech/Lume/issues/30)


### Bug Fixes

* **stage:** 誤って削除されていたdanmakuコンポーネントをstageに追加 ([#37](https://github.com/UniPro-tech/Lume/issues/37)) ([a45835a](https://github.com/UniPro-tech/Lume/commit/a45835ad7e7fe5898429b6064236a0dd33467544))

## [0.2.0](https://github.com/UniPro-tech/Lume/compare/v0.1.0...v0.2.0) (2026-12-26)


### Features

* implement calendar functionality with scheduling and timezone h… ([#21](https://github.com/UniPro-tech/Lume/issues/21)) ([c6620ff](https://github.com/UniPro-tech/Lume/commit/c6620fff9c541c694a261a740838a2c92ebe8e99))

## [0.1.0](https://github.com/UniPro-tech/Lume/compare/v0.0.1...v0.1.0) (2026-12-25)


### Features

* add Tailwind CSS styles and configuration ([5ae2500](https://github.com/UniPro-tech/Lume/commit/5ae25005f64d95a2faa5dcb87dbd62aa1f3bd1f7))
* Implement participant identity hashing and update media ticketing logic ([2647916](https://github.com/UniPro-tech/Lume/commit/2647916dc0d2b1360f2dfbbd55f5c9a003444107))


### Bug Fixes

* log room failures and recovered panics ([c26943b](https://github.com/UniPro-tech/Lume/commit/c26943b44901c6827425de6c783f6edfc69a91d8))
* nodecgを消した ([e84ebd9](https://github.com/UniPro-tech/Lume/commit/e84ebd9c239c2a57e65997794dbfcf350a5bcfd3))
* nodecgを消した ([#24](https://github.com/UniPro-tech/Lume/issues/24)) ([e84ebd9](https://github.com/UniPro-tech/Lume/commit/e84ebd9c239c2a57e65997794dbfcf350a5bcfd3))
* persist settings before rendering and require secure room access ([b60a829](https://github.com/UniPro-tech/Lume/commit/b60a8298e5c0f105ed7b46c0a9153b47c68354ef))
* report OIDC failures without response payloads ([9b2a27a](https://github.com/UniPro-tech/Lume/commit/9b2a27ad3a78e1cafd1fcb8e2d65b4a5538bcdc7))
