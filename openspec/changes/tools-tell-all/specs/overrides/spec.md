## ADDED Requirements

### Requirement: Override with single items
An override SHALL also be able to name items, by their path in the video folder. It SHALL play those along with what its tags and filters pick, and the status SHALL name them last. When it names nothing else and none of them is on the box any more, the box SHALL end it and log why once.

#### Scenario: an override plays one video by itself
- **GIVEN** `christmas/mochi.mp4` and `christmas/snow.mp4`, and an override for the item `christmas/mochi.mp4` until cleared
- **WHEN** the box plays two items
- **THEN** both are `christmas/mochi.mp4`
- **AND** the status is `christmas/mochi.mp4 (override until cleared)`

#### Scenario: an override plays an item along with a tag
- **GIVEN** `christmas/mochi.mp4`, `christmas/snow.mp4` and `halloween/fuzzy.mp4`, and an override for the tag `halloween` and the item `christmas/snow.mp4`
- **WHEN** the box plays three items
- **THEN** they are `halloween/fuzzy.mp4`, `christmas/snow.mp4`, then `halloween/fuzzy.mp4` again

#### Scenario: an override whose only item is gone is ended and logged
- **GIVEN** an override for the item `christmas/gone.mp4`, which isn't on the box
- **WHEN** the scheduler decides what to show
- **THEN** the override file is gone, the schedule applies, and `Ending the override: christmas/gone.mp4 isn't on the box any more.` is logged

#### Scenario: override file validation for items
- **WHEN** override files name items that aren't a list, `mochi.mp4` with no folder, or `christmas/a + b.mp4`
- **THEN** each is ignored, with `bad "items"`
