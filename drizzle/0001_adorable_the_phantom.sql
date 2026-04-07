CREATE TABLE `exercise_image_cache` (
	`id` int AUTO_INCREMENT NOT NULL,
	`cacheKey` varchar(512) NOT NULL,
	`exerciseName` varchar(255) NOT NULL,
	`gender` varchar(16) NOT NULL,
	`imageUrl` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `exercise_image_cache_id` PRIMARY KEY(`id`),
	CONSTRAINT `exercise_image_cache_cacheKey_unique` UNIQUE(`cacheKey`)
);
