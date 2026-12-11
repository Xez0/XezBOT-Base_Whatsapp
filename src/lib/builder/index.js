'use strict';

const Tools = require('./utils/Tools');
const MessageNode = require('./core/MessageNode');
const InteractiveV1 = require('./components/InteractiveV1');
const InteractiveV2 = require('./components/InteractiveV2');
const SliderBuilder = require('./components/SliderBuilder');
const GenAIBuilder = require('./components/GenAIBuilder');
const {
	AIRichError,
	ItemNotFoundError,
	DuplicateIdError,
	InvalidTargetError,
	ContentValidationError,
} = require('./core/Errors');

module.exports = {
	VERSION: '4.7 (Modularized)',
	Button: InteractiveV1,
	ButtonV2: InteractiveV2,
	Carousel: SliderBuilder,
	AIRich: GenAIBuilder,
	Toolkit: Tools,
	BaseBuilder: MessageNode,
	AIRichError,
	ItemNotFoundError,
	DuplicateIdError,
	InvalidTargetError,
	ContentValidationError,
};
