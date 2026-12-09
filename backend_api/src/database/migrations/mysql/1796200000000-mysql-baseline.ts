import type { MigrationInterface, QueryRunner } from 'typeorm';

// Schema MySQL/TiDB đúng như bản deploy đang có (entities tại main@416f061, trước đây tạo bằng synchronize).
// SQL do TypeORM sinh trên MySQL trống, không viết tay. DB đã có bảng users (do synchronize tạo) → bỏ qua, để
// không lỗi "table already exists" và không đụng dữ liệu thật; TypeORM vẫn ghi migration này là đã chạy.
export class MysqlBaseline1796200000000 implements MigrationInterface {
  name = 'MysqlBaseline1796200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('users')) return;
    await queryRunner.query("CREATE TABLE `plan_meal_items` (`id` varchar(36) NOT NULL, `plan_id` varchar(36) NOT NULL, `day_number` int NOT NULL, `meal_type` varchar(50) NOT NULL, `meal_name` varchar(255) NOT NULL, `portion` varchar(100) NULL, `calories` int NOT NULL, `protein_g` float NULL, `carbs_g` float NULL, `fat_g` float NULL, `ingredient_summary` text NULL, `created_at` datetime NOT NULL, INDEX `IDX_370b6deb185b904192fe07745b` (`plan_id`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await queryRunner.query("CREATE TABLE `plan_workout_items` (`id` varchar(36) NOT NULL, `plan_id` varchar(36) NOT NULL, `day_number` int NOT NULL, `workout_title` varchar(255) NULL, `exercise_name` varchar(255) NOT NULL, `sets` int NULL, `reps_or_duration` varchar(100) NULL, `muscle_group` varchar(100) NULL, `created_at` datetime NOT NULL, INDEX `IDX_e9a0321d9cc9852cf396e68851` (`plan_id`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await queryRunner.query("CREATE TABLE `plan_records` (`id` varchar(36) NOT NULL, `user_id` varchar(255) NOT NULL, `target_calories` int NOT NULL, `source` varchar(50) NULL, `bmi` float NULL, `bmr` int NULL, `tdee` int NULL, `protein_g` int NULL, `carbs_g` int NULL, `fat_g` int NULL, `day_count` int NULL, `plan_json` text NOT NULL, `created_at` datetime NOT NULL, INDEX `IDX_c55ecbac63bad2e89228039494` (`user_id`, `created_at`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await queryRunner.query("CREATE TABLE `users` (`id` varchar(36) NOT NULL, `email` varchar(320) NOT NULL, `name` varchar(200) NOT NULL, `password_hash` varchar(255) NULL, `profile_json` text NULL, `age` int NULL, `gender` varchar(20) NULL, `height_cm` float NULL, `weight_kg` float NULL, `bmi` float NULL, `goal` varchar(50) NULL, `activity_level` varchar(50) NULL, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE INDEX `IDX_97672ac88f789774dd47f7c8be` (`email`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await queryRunner.query("CREATE TABLE `feedback_receipts` (`plan_id` varchar(255) NOT NULL, `day_number` int NOT NULL, `owner_id` varchar(255) NULL, `request_hash` varchar(255) NOT NULL, `status` varchar(255) NOT NULL, `token` varchar(255) NOT NULL, `lease_until` bigint NOT NULL, `eating_status` varchar(50) NULL, `energy_level` varchar(50) NULL, `feedback_summary` text NULL, `has_danger_signs` tinyint NULL, `safety_warning` text NULL, `result_json` text NULL, PRIMARY KEY (`plan_id`, `day_number`)) ENGINE=InnoDB");
    await queryRunner.query("ALTER TABLE `plan_meal_items` ADD CONSTRAINT `FK_370b6deb185b904192fe07745b2` FOREIGN KEY (`plan_id`) REFERENCES `plan_records`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE `plan_workout_items` ADD CONSTRAINT `FK_e9a0321d9cc9852cf396e688519` FOREIGN KEY (`plan_id`) REFERENCES `plan_records`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE `plan_records` ADD CONSTRAINT `FK_e4de63ebd727c8027fb80938dfb` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION");
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("ALTER TABLE `plan_records` DROP FOREIGN KEY `FK_e4de63ebd727c8027fb80938dfb`");
    await queryRunner.query("ALTER TABLE `plan_workout_items` DROP FOREIGN KEY `FK_e9a0321d9cc9852cf396e688519`");
    await queryRunner.query("ALTER TABLE `plan_meal_items` DROP FOREIGN KEY `FK_370b6deb185b904192fe07745b2`");
    await queryRunner.query("DROP TABLE `feedback_receipts`");
    await queryRunner.query("DROP INDEX `IDX_97672ac88f789774dd47f7c8be` ON `users`");
    await queryRunner.query("DROP TABLE `users`");
    await queryRunner.query("DROP INDEX `IDX_c55ecbac63bad2e89228039494` ON `plan_records`");
    await queryRunner.query("DROP TABLE `plan_records`");
    await queryRunner.query("DROP INDEX `IDX_e9a0321d9cc9852cf396e68851` ON `plan_workout_items`");
    await queryRunner.query("DROP TABLE `plan_workout_items`");
    await queryRunner.query("DROP INDEX `IDX_370b6deb185b904192fe07745b` ON `plan_meal_items`");
    await queryRunner.query("DROP TABLE `plan_meal_items`");
  }
}
